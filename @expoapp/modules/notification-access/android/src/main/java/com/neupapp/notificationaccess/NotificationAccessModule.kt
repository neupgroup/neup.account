package com.neupapp.notificationaccess

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.provider.Settings
import android.provider.Settings.Secure
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// Exposes Android's notification listener access settings and current grant state.
class NotificationAccessModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("NotificationAccess")

    Function("hasNotificationAccess") {
      val context = appContext.reactContext ?: return@Function false
      hasNotificationAccess(context)
    }

    AsyncFunction("openNotificationAccessSettings") { promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject("NO_ACTIVITY", "The app activity is not available.", null)
        return@AsyncFunction
      }

      val settingsIntents = listOf(
        Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS).putExtra(
          Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME,
          ComponentName(activity.packageName, "${activity.packageName}.NotificationListenerService").flattenToString(),
        ),
        Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).putExtra(
          "android.provider.extra.NOTIFICATION_LISTENER_COMPONENT_NAME",
          ComponentName(activity.packageName, "${activity.packageName}.NotificationListenerService").flattenToString(),
        ),
        Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS),
      )
      val launchErrors = mutableListOf<String>()
      for (settingsIntent in settingsIntents) {
        try {
          if (settingsIntent.resolveActivity(activity.packageManager) == null) {
            launchErrors.add("No system activity for ${settingsIntent.action}")
            continue
          }
          activity.startActivity(settingsIntent)
          promise.resolve(true)
          return@AsyncFunction
        } catch (error: Exception) {
          launchErrors.add("${settingsIntent.action}: ${error.message ?: error.javaClass.simpleName}")
        }
      }

      run {
        promise.reject(
          "SETTINGS_UNAVAILABLE",
          launchErrors.joinToString("; ").ifEmpty { "Android notification access settings could not be opened." },
          null,
        )
      }
    }
  }

  // Checks Android's secure notification listener allowlist for this app package.
  private fun hasNotificationAccess(context: Context): Boolean {
    val enabledListeners = Secure.getString(
      context.contentResolver,
      "enabled_notification_listeners",
    ) ?: return false
    return enabledListeners.split(':').any { listener ->
      ComponentName.unflattenFromString(listener)?.packageName == context.packageName
    }
  }
}
