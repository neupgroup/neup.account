package com.neupapp.digitaltimesettings

import android.app.AppOpsManager
import android.app.usage.UsageStatsManager
import android.app.usage.UsageEvents
import android.os.Build
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Process
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.Promise
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

// Exposes the Android Usage Access settings screen to the Digital Time page.
class DigitalTimeSettingsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("DigitalTimeSettings")

    Function("hasUsageAccess") {
      val context = appContext.reactContext ?: return@Function false
      val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
      appOps.checkOpNoThrow(
        AppOpsManager.OPSTR_GET_USAGE_STATS,
        Process.myUid(),
        context.packageName,
      ) == AppOpsManager.MODE_ALLOWED
    }

    AsyncFunction("queryUsageStats") { startTimeMillis: Double, endTimeMillis: Double ->
      val context = appContext.reactContext
        ?: throw IllegalStateException("The app context is not available.")
      if (!hasUsageAccess(context)) {
        throw SecurityException("Usage Access has not been granted to this app.")
      }

      queryDailyUsageStats(context, startTimeMillis.toLong(), endTimeMillis.toLong())
    }

    AsyncFunction("queryAppUsageDetails") { packageName: String, startTimeMillis: Double, endTimeMillis: Double ->
      val context = appContext.reactContext
        ?: throw IllegalStateException("The app context is not available.")
      if (!hasUsageAccess(context)) {
        throw SecurityException("Usage Access has not been granted to this app.")
      }

      queryAppUsageDetails(context, packageName, startTimeMillis.toLong(), endTimeMillis.toLong())
    }

    AsyncFunction("openUsageAccessSettings") { promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject("NO_ACTIVITY", "The app activity is not available.", null)
        return@AsyncFunction
      }

      try {
        val intent = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)
        activity.startActivity(intent)
        promise.resolve(true)
      } catch (usageSettingsError: Exception) {
        try {
          activity.startActivity(Intent(Settings.ACTION_SETTINGS))
          promise.resolve(true)
        } catch (settingsError: Exception) {
          promise.reject(
            "SETTINGS_UNAVAILABLE",
            settingsError.message ?: usageSettingsError.message ?: "Android settings could not be opened.",
            settingsError,
          )
        }
      }
    }
  }

  // Checks the app-op that Android uses to grant special Usage Access.
  private fun hasUsageAccess(context: Context): Boolean {
    val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
    return appOps.checkOpNoThrow(
      AppOpsManager.OPSTR_GET_USAGE_STATS,
      Process.myUid(),
      context.packageName,
    ) == AppOpsManager.MODE_ALLOWED
  }

  // Reads foreground duration, package foreground entries, active days, and last use.
  private fun queryAppUsageDetails(
    context: Context,
    packageName: String,
    startMillis: Long,
    endMillis: Long,
  ): Map<String, Any> {
    val manager = context.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
    val matchingStats = manager.queryUsageStats(
      UsageStatsManager.INTERVAL_DAILY,
      startMillis,
      endMillis,
    ).filter { it.packageName == packageName }
    val durationMillis = matchingStats.sumOf { it.totalTimeInForeground }
    val lastUsedMillis = matchingStats.maxOfOrNull { it.lastTimeUsed } ?: 0L
    val dateFormatter = SimpleDateFormat("yyyy-MM-dd", Locale.getDefault())
    val activeDays = matchingStats.filter { it.totalTimeInForeground > 0L }
      .map { dateFormatter.format(Date(it.firstTimeStamp)) }
      .distinct()
      .size

    val events = manager.queryEvents(startMillis, endMillis)
    val event = UsageEvents.Event()
    var foregroundPackage: String? = null
    var openCount = 0
    val foregroundEventType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      UsageEvents.Event.ACTIVITY_RESUMED
    } else {
      @Suppress("DEPRECATION")
      UsageEvents.Event.MOVE_TO_FOREGROUND
    }

    while (events.hasNextEvent()) {
      events.getNextEvent(event)
      if (event.eventType == foregroundEventType) {
        val resumedPackage = event.packageName
        if (resumedPackage == packageName && foregroundPackage != packageName) {
          openCount += 1
        }
        foregroundPackage = resumedPackage
      } else if (event.eventType == UsageEvents.Event.SCREEN_NON_INTERACTIVE ||
        event.eventType == UsageEvents.Event.KEYGUARD_SHOWN) {
        foregroundPackage = null
      }
    }

    return mapOf(
      "packageName" to packageName,
      "appName" to applicationLabel(context, packageName),
      "durationSeconds" to (durationMillis / 1000L).toInt(),
      "openCount" to openCount,
      "activeDays" to activeDays,
      "lastUsedMillis" to lastUsedMillis.toDouble(),
    )
  }

  // Reads daily foreground duration and resolves visible application labels.
  private fun queryDailyUsageStats(context: Context, startMillis: Long, endMillis: Long): List<Map<String, Any>> {
    val usageStatsManager = context.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
    val output = mutableListOf<Map<String, Any>>()
    val day = Calendar.getInstance().apply {
      timeInMillis = startMillis
      set(Calendar.HOUR_OF_DAY, 0)
      set(Calendar.MINUTE, 0)
      set(Calendar.SECOND, 0)
      set(Calendar.MILLISECOND, 0)
    }

    while (day.timeInMillis < endMillis) {
      val dayStart = day.timeInMillis
      val nextDay = (day.clone() as Calendar).apply { add(Calendar.DAY_OF_YEAR, 1) }
      val bucketEnd = minOf(nextDay.timeInMillis, endMillis)
      val usageByPackage = mutableMapOf<String, Long>()

      usageStatsManager.queryUsageStats(
        UsageStatsManager.INTERVAL_DAILY,
        maxOf(dayStart, startMillis),
        bucketEnd,
      ).forEach { usage ->
        val duration = usage.totalTimeInForeground
        if (duration > 0) {
          usageByPackage[usage.packageName] = (usageByPackage[usage.packageName] ?: 0L) + duration
        }
      }

      usageByPackage.forEach { (packageName, durationMillis) ->
        output.add(
          mapOf(
            "packageName" to packageName,
            "appName" to applicationLabel(context, packageName),
            "dayStartMillis" to dayStart.toDouble(),
            "dayEndMillis" to nextDay.timeInMillis.toDouble(),
            "durationSeconds" to (durationMillis / 1000L).toInt(),
          ),
        )
      }

      day.add(Calendar.DAY_OF_YEAR, 1)
    }

    return output
  }

  // Resolves an app's user-facing name without requesting broad package visibility.
  private fun applicationLabel(context: Context, packageName: String): String {
    return try {
      val packageManager = context.packageManager
      val applicationInfo = if (android.os.Build.VERSION.SDK_INT >= 33) {
        packageManager.getApplicationInfo(
          packageName,
          PackageManager.ApplicationInfoFlags.of(0),
        )
      } else {
        @Suppress("DEPRECATION")
        packageManager.getApplicationInfo(packageName, 0)
      }
      packageManager.getApplicationLabel(applicationInfo).toString()
    } catch (_: PackageManager.NameNotFoundException) {
      packageName
    }
  }
}
