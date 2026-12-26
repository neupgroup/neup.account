const fs = require('fs/promises');
const path = require('path');
const { withDangerousMod, withMainApplication, withXcodeProject, withInfoPlist } = require('@expo/config-plugins');

const packageName = 'com.neupgroup.neupapp';

// Adds the native Android bridge that queries system-connected Bluetooth profiles.
function withConnectedBluetoothDevices(config) {
  config = withMainApplication(config, (modConfig) => {
    const { language, contents } = modConfig.modResults;
    if (language !== 'kt') {
      throw new Error('Connected Bluetooth device support requires a Kotlin MainApplication.');
    }

    const packageRegistration = 'add(ConnectedBluetoothDevicesPackage())';
    if (!contents.includes(packageRegistration)) {
      modConfig.modResults.contents = contents.replace(
        /PackageList\(this\)\.packages\.apply\s*\{/,
        (match) => `${match}\n          ${packageRegistration}`,
      );
    }
    return modConfig;
  });

  config = withDangerousMod(config, ['ios', async (modConfig) => {
    const sourceDirectory = path.join(modConfig.modRequest.platformProjectRoot, 'NeupApp');
    await fs.mkdir(sourceDirectory, { recursive: true });
    await fs.writeFile(path.join(sourceDirectory, 'DeviceBattery.swift'), deviceBatterySwiftSource);
    await fs.writeFile(path.join(sourceDirectory, 'DeviceBatteryBridge.m'), deviceBatteryBridgeSource);
    return modConfig;
  }]);

  config = withInfoPlist(config, (modConfig) => {
    modConfig.modResults.NSLocationWhenInUseUsageDescription =
      'NeupApp uses your permission to show this device’s last known location on its device details page.';
    return modConfig;
  });

  config = withXcodeProject(config, (modConfig) => {
    const project = modConfig.modResults;
    const target = project.getFirstTarget().uuid;
    const swiftFile = 'NeupApp/DeviceBattery.swift';
    const bridgeFile = 'NeupApp/DeviceBatteryBridge.m';
    if (!project.hasFile(swiftFile)) project.addSourceFile(swiftFile, { target });
    if (!project.hasFile(bridgeFile)) project.addSourceFile(bridgeFile, { target });
    return modConfig;
  });

  return withDangerousMod(config, ['android', async (modConfig) => {
    const sourceDirectory = path.join(
      modConfig.modRequest.platformProjectRoot,
      'app/src/main/java',
      ...packageName.split('.'),
    );
    await fs.mkdir(sourceDirectory, { recursive: true });
    await fs.writeFile(
      path.join(sourceDirectory, 'ConnectedBluetoothDevicesModule.kt'),
      connectedBluetoothModuleSource,
    );
    await fs.writeFile(
      path.join(sourceDirectory, 'ConnectedBluetoothDevicesPackage.kt'),
      connectedBluetoothPackageSource,
    );
    return modConfig;
  }]);
}

const deviceBatterySwiftSource = `import AVFoundation
import CoreLocation
import Foundation
import Network
import React
import UIKit

@objc(DeviceBattery)
class DeviceBattery: NSObject, CLLocationManagerDelegate {
  private var locationManager: CLLocationManager?
  private var locationResolve: RCTPromiseResolveBlock?
  private var locationReject: RCTPromiseRejectBlock?
  private var pathMonitor: NWPathMonitor?
  private var soundPlayer: AVAudioPlayer?

  @objc static func requiresMainQueueSetup() -> Bool { true }

  @objc func getBatteryInfo(_ resolve: RCTPromiseResolveBlock, rejecter reject: RCTPromiseRejectBlock) {
    DispatchQueue.main.async {
      UIDevice.current.isBatteryMonitoringEnabled = true
      let level = UIDevice.current.batteryLevel
      guard level >= 0 else {
        reject("BATTERY_STATUS_UNAVAILABLE", "Battery status is unavailable.", nil)
        return
      }
      let state = UIDevice.current.batteryState
      resolve(["level": Double(level), "isCharging": state == .charging || state == .full])
    }
  }

  @objc func getDeviceStatus(_ resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
    DispatchQueue.main.async {
      let audioSession = AVAudioSession.sharedInstance()
      let volume = Int((audioSession.outputVolume * 100).rounded())
      let monitor = NWPathMonitor()
      self.pathMonitor = monitor
      monitor.pathUpdateHandler = { path in
        monitor.cancel()
        self.pathMonitor = nil
        resolve([
          "volumes": ["media": ["current": volume, "maximum": 100]],
          "ringerMode": NSNull(),
          "wifiConnected": path.usesInterfaceType(.wifi),
          "mobileDataConnected": path.usesInterfaceType(.cellular),
          "gpsEnabled": CLLocationManager.locationServicesEnabled(),
        ])
      }
      monitor.start(queue: DispatchQueue(label: "com.neupgroup.neupapp.device-network"))
    }
  }

  @objc func getCurrentDeviceLocation(_ resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
    DispatchQueue.main.async {
      guard CLLocationManager.locationServicesEnabled() else {
        reject("LOCATION_SERVICES_DISABLED", "Location Services are turned off.", nil)
        return
      }
      let manager = CLLocationManager()
      manager.delegate = self
      self.locationManager = manager
      self.locationResolve = resolve
      self.locationReject = reject
      switch manager.authorizationStatus {
      case .authorizedAlways, .authorizedWhenInUse:
        manager.requestLocation()
      case .notDetermined:
        manager.requestWhenInUseAuthorization()
      default:
        self.finishLocation(error: NSError(domain: "DeviceLocation", code: 1, userInfo: [NSLocalizedDescriptionKey: "Location permission was not granted."]))
      }
    }
  }

  func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
    if manager.authorizationStatus == .authorizedAlways || manager.authorizationStatus == .authorizedWhenInUse {
      manager.requestLocation()
    } else if manager.authorizationStatus == .denied || manager.authorizationStatus == .restricted {
      finishLocation(error: NSError(domain: "DeviceLocation", code: 1, userInfo: [NSLocalizedDescriptionKey: "Location permission was not granted."]))
    }
  }

  func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
    guard let location = locations.last else {
      finishLocation(error: NSError(domain: "DeviceLocation", code: 2, userInfo: [NSLocalizedDescriptionKey: "No location was returned."]))
      return
    }
    locationResolve?([
      "latitude": location.coordinate.latitude,
      "longitude": location.coordinate.longitude,
      "timestamp": location.timestamp.timeIntervalSince1970 * 1000,
      "accuracyMeters": location.horizontalAccuracy,
    ])
    clearLocationRequest()
  }

  func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
    finishLocation(error: error)
  }

  @objc func ringDevice(_ resolve: RCTPromiseResolveBlock, rejecter reject: RCTPromiseRejectBlock) {
    DispatchQueue.main.async {
      do {
        let session = AVAudioSession.sharedInstance()
        try session.setCategory(.playback, options: [.mixWithOthers])
        try session.setActive(true)
        self.soundPlayer = try AVAudioPlayer(data: Self.makeToneWav(seconds: 10))
        self.soundPlayer?.numberOfLoops = 1
        self.soundPlayer?.play()
        resolve(true)
        DispatchQueue.main.asyncAfter(deadline: .now() + 10.5) {
          self.soundPlayer?.stop()
          self.soundPlayer = nil
          try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        }
      } catch {
        reject("DEVICE_RING_UNAVAILABLE", "Could not play the device alert sound.", error)
      }
    }
  }

  private func finishLocation(error: Error) {
    locationReject?("DEVICE_LOCATION_UNAVAILABLE", error.localizedDescription, error)
    clearLocationRequest()
  }

  private func clearLocationRequest() {
    locationResolve = nil
    locationReject = nil
    locationManager?.delegate = nil
    locationManager = nil
  }

  private static func makeToneWav(seconds: Int) -> Data {
    let sampleRate: UInt32 = 16000
    let sampleCount = Int(sampleRate) * seconds
    let dataSize = UInt32(sampleCount)
    var data = Data()
    data.append(contentsOf: Array("RIFF".utf8))
    appendUInt32(36 + dataSize, to: &data)
    data.append(contentsOf: Array("WAVEfmt ".utf8))
    appendUInt32(16, to: &data)
    appendUInt16(1, to: &data)
    appendUInt16(1, to: &data)
    appendUInt32(sampleRate, to: &data)
    appendUInt32(sampleRate, to: &data)
    appendUInt16(1, to: &data)
    appendUInt16(8, to: &data)
    data.append(contentsOf: Array("data".utf8))
    appendUInt32(dataSize, to: &data)
    for index in 0..<sampleCount {
      let phase = Double(index) / Double(sampleRate)
      let pulse = Int(sampleRate * 2)
      let envelope = (index % pulse < Int(sampleRate / 3)) ? 1.0 : 0.0
      data.append(UInt8(max(0, min(255, Int(128 + sin(2 * Double.pi * 880 * phase) * 90 * envelope)))))
    }
    return data
  }

  private static func appendUInt16(_ value: UInt16, to data: inout Data) {
    data.append(UInt8(value & 0xff))
    data.append(UInt8((value >> 8) & 0xff))
  }

  private static func appendUInt32(_ value: UInt32, to data: inout Data) {
    data.append(UInt8(value & 0xff))
    data.append(UInt8((value >> 8) & 0xff))
    data.append(UInt8((value >> 16) & 0xff))
    data.append(UInt8((value >> 24) & 0xff))
  }
}`;

const deviceBatteryBridgeSource = `#import <React/RCTBridgeModule.h>

@interface RCT_EXTERN_MODULE(DeviceBattery, NSObject)
RCT_EXTERN_METHOD(getBatteryInfo:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
RCT_EXTERN_METHOD(getDeviceStatus:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
RCT_EXTERN_METHOD(getCurrentDeviceLocation:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
RCT_EXTERN_METHOD(ringDevice:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
@end
`;

const connectedBluetoothModuleSource = `package ${packageName}

import android.Manifest
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothProfile
import android.bluetooth.BluetoothDevice
import android.media.AudioManager
import android.media.ToneGenerator
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.os.Build
import android.os.BatteryManager
import android.location.LocationManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.provider.Settings
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap

// Exposes system Bluetooth profile connections to the React Native app.
class ConnectedBluetoothDevicesModule(context: ReactApplicationContext) : ReactContextBaseJavaModule(context), LifecycleEventListener {
  private var discoveryReceiver: BroadcastReceiver? = null
  private val discoveredClassicDevices = linkedMapOf<String, WritableMap>()

  init {
    context.addLifecycleEventListener(this)
  }

  override fun getName() = "ConnectedBluetoothDevices"

  @ReactMethod
  fun getBatteryInfo(promise: Promise) {
    try {
      val batteryIntent = reactApplicationContext.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        ?: throw IllegalStateException("Battery status is unavailable.")
      val level = batteryIntent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
      val scale = batteryIntent.getIntExtra(BatteryManager.EXTRA_SCALE, -1)
      if (level < 0 || scale <= 0) throw IllegalStateException("Battery level is unavailable.")
      val status = batteryIntent.getIntExtra(BatteryManager.EXTRA_STATUS, -1)
      val isCharging = status == BatteryManager.BATTERY_STATUS_CHARGING
        || status == BatteryManager.BATTERY_STATUS_FULL
      val result = Arguments.createMap().apply {
        putDouble("level", level.toDouble() / scale.toDouble())
        putBoolean("isCharging", isCharging)
      }
      promise.resolve(result)
    } catch (error: Exception) {
      promise.reject("BATTERY_STATUS_UNAVAILABLE", "Could not read this device's battery status.", error)
    }
  }

  @ReactMethod
  fun getDeviceStatus(promise: Promise) {
    try {
      val audio = reactApplicationContext.getSystemService(Context.AUDIO_SERVICE) as AudioManager
      val streams = listOf(
        "media" to AudioManager.STREAM_MUSIC,
        "ring" to AudioManager.STREAM_RING,
        "notification" to AudioManager.STREAM_NOTIFICATION,
        "alarm" to AudioManager.STREAM_ALARM,
      )
      val volumes = Arguments.createMap().apply {
        streams.forEach { (name, stream) ->
          val volume = Arguments.createMap().apply {
            putInt("current", audio.getStreamVolume(stream))
            putInt("maximum", audio.getStreamMaxVolume(stream))
          }
          putMap(name, volume)
        }
      }
      val connectivity = reactApplicationContext.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
      val capabilities = connectivity.activeNetwork?.let(connectivity::getNetworkCapabilities)
      val locationManager = reactApplicationContext.getSystemService(Context.LOCATION_SERVICE) as LocationManager
      promise.resolve(Arguments.createMap().apply {
        putMap("volumes", volumes)
        putString("ringerMode", when (audio.ringerMode) {
          AudioManager.RINGER_MODE_SILENT -> "silent"
          AudioManager.RINGER_MODE_VIBRATE -> "vibrate"
          else -> "normal"
        })
        putBoolean("wifiConnected", capabilities?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true)
        putBoolean("mobileDataConnected", capabilities?.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) == true)
        putBoolean("gpsEnabled", locationManager.isProviderEnabled(LocationManager.GPS_PROVIDER))
      })
    } catch (error: Exception) {
      promise.reject("DEVICE_STATUS_UNAVAILABLE", "Could not read this device's system status.", error)
    }
  }

  @ReactMethod
  fun getCurrentDeviceLocation(promise: Promise) {
    if (reactApplicationContext.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED &&
      reactApplicationContext.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) != PackageManager.PERMISSION_GRANTED
    ) {
      promise.reject("LOCATION_PERMISSION_REQUIRED", "Location permission has not been granted.")
      return
    }
    try {
      val locationManager = reactApplicationContext.getSystemService(Context.LOCATION_SERVICE) as LocationManager
      val latest = locationManager.allProviders
        .mapNotNull { provider -> locationManager.getLastKnownLocation(provider) }
        .maxByOrNull { it.time }
      if (latest == null) {
        promise.resolve(null)
        return
      }
      promise.resolve(Arguments.createMap().apply {
        putDouble("latitude", latest.latitude)
        putDouble("longitude", latest.longitude)
        putDouble("timestamp", latest.time.toDouble())
        putDouble("accuracyMeters", latest.accuracy.toDouble())
      })
    } catch (error: Exception) {
      promise.reject("DEVICE_LOCATION_UNAVAILABLE", "Could not read this device's last known location.", error)
    }
  }

  @ReactMethod
  fun ringDevice(promise: Promise) {
    try {
      val tone = ToneGenerator(AudioManager.STREAM_ALARM, 100)
      val started = tone.startTone(ToneGenerator.TONE_PROP_BEEP, 10000)
      if (!started) {
        tone.release()
        throw IllegalStateException("The alarm sound could not be started.")
      }
      android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({ tone.release() }, 10500)
      promise.resolve(true)
    } catch (error: Exception) {
      promise.reject("DEVICE_RING_UNAVAILABLE", "Could not ring this device.", error)
    }
  }

  @ReactMethod
  fun startClassicDiscovery(promise: Promise) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
      reactApplicationContext.checkSelfPermission(Manifest.permission.BLUETOOTH_SCAN) != PackageManager.PERMISSION_GRANTED
    ) {
      promise.reject("BLUETOOTH_SCAN_PERMISSION_REQUIRED", "Bluetooth scan permission has not been granted.")
      return
    }
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S &&
      reactApplicationContext.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED
    ) {
      promise.reject("BLUETOOTH_LOCATION_PERMISSION_REQUIRED", "Location permission has not been granted for Bluetooth discovery.")
      return
    }

    try {
      stopClassicDiscoveryInternal()
      discoveredClassicDevices.clear()
      val adapter = (reactApplicationContext.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager).adapter
        ?: throw IllegalStateException("Bluetooth adapter is unavailable.")
      if (!adapter.isEnabled) throw IllegalStateException("Bluetooth is turned off.")
      val receiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
          if (intent?.action != BluetoothDevice.ACTION_FOUND) return
          val device = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE, BluetoothDevice::class.java)
          } else {
            @Suppress("DEPRECATION")
            intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE)
          } ?: return
          val entry = Arguments.createMap().apply {
            putString("id", device.address)
            putString("bluetoothAddress", device.address)
            putString("name", device.name ?: "Unnamed Bluetooth device")
            putString("technology", technologyForDeviceType(device.type))
            putString("deviceType", deviceType(device.bluetoothClass))
            putInt("deviceClass", device.bluetoothClass?.deviceClass ?: 0)
            putArray("supportedProfiles", Arguments.createArray())
            putArray("gattServiceUUIDs", Arguments.createArray())
            putString("pairingStatus", pairingStatus(device.bondState))
            putString("connectionStatus", "disconnected")
          }
          discoveredClassicDevices[device.address] = entry
          sendEvent("classicBluetoothDeviceFound", entry)
        }
      }
      discoveryReceiver = receiver
      val filter = IntentFilter(BluetoothDevice.ACTION_FOUND)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        reactApplicationContext.registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED)
      } else {
        @Suppress("DEPRECATION")
        reactApplicationContext.registerReceiver(receiver, filter)
      }
      if (!adapter.startDiscovery()) throw IllegalStateException("Android could not start Bluetooth discovery.")
      promise.resolve(true)
    } catch (error: SecurityException) {
      stopClassicDiscoveryInternal()
      promise.reject("BLUETOOTH_ACCESS_DENIED", error.message, error)
    } catch (error: Exception) {
      stopClassicDiscoveryInternal()
      promise.reject("BLUETOOTH_DISCOVERY_FAILED", error.message, error)
    }
  }

  @ReactMethod
  fun stopClassicDiscovery(promise: Promise) {
    try {
      stopClassicDiscoveryInternal()
      promise.resolve(true)
    } catch (error: Exception) {
      promise.reject("BLUETOOTH_DISCOVERY_STOP_FAILED", error.message, error)
    }
  }

  @ReactMethod
  fun getDiscoveredClassicDevices(promise: Promise) {
    val result = Arguments.createArray()
    discoveredClassicDevices.values.forEach(result::pushMap)
    promise.resolve(result)
  }

  private fun stopClassicDiscoveryInternal() {
    try {
      (reactApplicationContext.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager).adapter?.cancelDiscovery()
    } catch (_: Exception) {
      // Discovery may already have stopped or Bluetooth permission may have changed.
    }
    discoveryReceiver?.let { receiver ->
      try { reactApplicationContext.unregisterReceiver(receiver) } catch (_: Exception) { }
    }
    discoveryReceiver = null
  }

  private fun sendEvent(eventName: String, params: WritableMap) {
    reactApplicationContext.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
      .emit(eventName, params)
  }

  override fun onHostResume() = Unit
  override fun onHostPause() = Unit
  override fun onHostDestroy() { stopClassicDiscoveryInternal() }

  override fun onCatalystInstanceDestroy() {
    stopClassicDiscoveryInternal()
    reactApplicationContext.removeLifecycleEventListener(this)
    super.onCatalystInstanceDestroy()
  }

  @ReactMethod
  fun getConnectedDevices(promise: Promise) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
      reactApplicationContext.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED
    ) {
      promise.reject("BLUETOOTH_PERMISSION_REQUIRED", "Bluetooth connect permission has not been granted.")
      return
    }

    try {
      val bluetoothManager = reactApplicationContext.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager
      val profiles = listOf(
        BluetoothProfile.A2DP,
        BluetoothProfile.HEADSET,
        BluetoothProfile.HEALTH,
        BluetoothProfile.GATT,
        BluetoothProfile.GATT_SERVER,
        BluetoothProfile.HEARING_AID,
        BluetoothProfile.LE_AUDIO,
      )
      val devicesByAddress = linkedMapOf<String, WritableMap>()
      val profilesByAddress = linkedMapOf<String, MutableSet<String>>()

      profiles.forEach { profile ->
        try {
          bluetoothManager.getConnectedDevices(profile).forEach { device ->
            devicesByAddress.getOrPut(device.address) {
              Arguments.createMap().apply {
                putString("id", device.address)
                putString("bluetoothAddress", device.address)
                putString("name", device.name ?: "Unnamed Bluetooth device")
                putString("technology", technologyForDeviceType(device.type))
                putString("deviceType", deviceType(device.bluetoothClass))
                putInt("deviceClass", device.bluetoothClass?.deviceClass ?: 0)
                putArray("supportedProfiles", Arguments.createArray())
                putArray("gattServiceUUIDs", Arguments.createArray())
                putString("pairingStatus", pairingStatus(device.bondState))
                putString("connectionStatus", "connected")
                putInt("profile", profile)
              }
            }
            profilesByAddress.getOrPut(device.address) { linkedSetOf() }.add(profileName(profile))
          }
        } catch (_: Exception) {
          // Some Bluetooth profiles are not supported by every Android device.
        }
      }

      profilesByAddress.forEach { (address, names) ->
        val supportedProfiles = Arguments.createArray()
        names.forEach(supportedProfiles::pushString)
        devicesByAddress[address]?.putArray("supportedProfiles", supportedProfiles)
      }

      val result: WritableArray = Arguments.createArray()
      devicesByAddress.values.forEach(result::pushMap)
      promise.resolve(result)
    } catch (error: SecurityException) {
      promise.reject("BLUETOOTH_ACCESS_DENIED", error.message, error)
    } catch (error: Exception) {
      promise.reject("BLUETOOTH_QUERY_FAILED", error.message, error)
    }
  }

  @ReactMethod
  fun getPairedDevices(promise: Promise) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
      reactApplicationContext.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED
    ) {
      promise.reject("BLUETOOTH_PERMISSION_REQUIRED", "Bluetooth connect permission has not been granted.")
      return
    }

    try {
      val bluetoothManager = reactApplicationContext.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager
      val result: WritableArray = Arguments.createArray()
      bluetoothManager.adapter?.bondedDevices?.forEach { device ->
        val entry = Arguments.createMap().apply {
          putString("id", device.address)
          putString("bluetoothAddress", device.address)
          putString("name", device.name ?: "Unnamed Bluetooth device")
          putString("technology", technologyForDeviceType(device.type))
          putString("deviceType", deviceType(device.bluetoothClass))
          putInt("deviceClass", device.bluetoothClass?.deviceClass ?: 0)
          putArray("supportedProfiles", Arguments.createArray())
          putArray("gattServiceUUIDs", Arguments.createArray())
          putString("pairingStatus", pairingStatus(device.bondState))
          putString("connectionStatus", "unknown")
        }
        result.pushMap(entry)
      }
      promise.resolve(result)
    } catch (error: SecurityException) {
      promise.reject("BLUETOOTH_ACCESS_DENIED", error.message, error)
    } catch (error: Exception) {
      promise.reject("BLUETOOTH_QUERY_FAILED", error.message, error)
    }
  }

  // Returns Android's current bond state for one Bluetooth device.
  @ReactMethod
  fun getPairingStatus(deviceId: String, promise: Promise) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
      reactApplicationContext.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED
    ) {
      promise.reject("BLUETOOTH_PERMISSION_REQUIRED", "Bluetooth connect permission has not been granted.")
      return
    }

    try {
      val adapter = (reactApplicationContext.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager).adapter
      val device = adapter?.getRemoteDevice(deviceId)
        ?: throw IllegalStateException("Bluetooth adapter is unavailable.")
      promise.resolve(pairingStatus(device.bondState))
    } catch (error: SecurityException) {
      promise.reject("BLUETOOTH_ACCESS_DENIED", error.message, error)
    } catch (error: Exception) {
      promise.reject("BLUETOOTH_PAIRING_STATUS_FAILED", error.message, error)
    }
  }

  // Starts Android's system-managed pairing flow for one Bluetooth device.
  @ReactMethod
  fun pairDevice(deviceId: String, promise: Promise) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
      reactApplicationContext.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED
    ) {
      promise.reject("BLUETOOTH_PERMISSION_REQUIRED", "Bluetooth connect permission has not been granted.")
      return
    }

    try {
      val adapter = (reactApplicationContext.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager).adapter
      val device = adapter?.getRemoteDevice(deviceId)
        ?: throw IllegalStateException("Bluetooth adapter is unavailable.")
      if (device.bondState == android.bluetooth.BluetoothDevice.BOND_BONDED) {
        promise.resolve(true)
      } else {
        promise.resolve(device.createBond())
      }
    } catch (error: SecurityException) {
      promise.reject("BLUETOOTH_ACCESS_DENIED", error.message, error)
    } catch (error: Exception) {
      promise.reject("BLUETOOTH_PAIRING_FAILED", error.message, error)
    }
  }

  // Removes the system bond for a Bluetooth device.
  @ReactMethod
  fun unpairDevice(deviceId: String, promise: Promise) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
      reactApplicationContext.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED
    ) {
      promise.reject("BLUETOOTH_PERMISSION_REQUIRED", "Bluetooth connect permission has not been granted.")
      return
    }

    try {
      val adapter = (reactApplicationContext.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager).adapter
      val device = adapter?.getRemoteDevice(deviceId)
        ?: throw IllegalStateException("Bluetooth adapter is unavailable.")
      if (device.bondState != android.bluetooth.BluetoothDevice.BOND_BONDED) {
        promise.resolve(true)
        return
      }

      val removeBond = device.javaClass.getMethod("removeBond")
      promise.resolve(removeBond.invoke(device) as? Boolean ?: false)
    } catch (error: SecurityException) {
      promise.reject("BLUETOOTH_ACCESS_DENIED", error.message, error)
    } catch (error: Exception) {
      promise.reject("BLUETOOTH_UNPAIR_FAILED", error.message, error)
    }
  }

  // Opens Android Bluetooth settings for profile connections managed by the system.
  @ReactMethod
  fun openBluetoothSettings(promise: Promise) {
    try {
      val intent = Intent(Settings.ACTION_BLUETOOTH_SETTINGS).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      reactApplicationContext.startActivity(intent)
      promise.resolve(true)
    } catch (error: Exception) {
      promise.reject("BLUETOOTH_SETTINGS_UNAVAILABLE", error.message, error)
    }
  }
 
  // Maps Android Bluetooth class metadata to a broad accessory category.
  private fun deviceType(bluetoothClass: android.bluetooth.BluetoothClass?): String {
    val deviceInfo = bluetoothClass ?: return "unknown"
    val deviceClass = deviceInfo.deviceClass
    return when (deviceInfo.majorDeviceClass) {
      android.bluetooth.BluetoothClass.Device.Major.PERIPHERAL -> when (deviceClass) {
        android.bluetooth.BluetoothClass.Device.PERIPHERAL_KEYBOARD,
        android.bluetooth.BluetoothClass.Device.PERIPHERAL_KEYBOARD_POINTING -> "keyboard"
        android.bluetooth.BluetoothClass.Device.PERIPHERAL_POINTING -> "mouse"
        else -> "peripheral"
      }
      android.bluetooth.BluetoothClass.Device.AUDIO_VIDEO_HEADPHONES,
      android.bluetooth.BluetoothClass.Device.AUDIO_VIDEO_WEARABLE_HEADSET,
      android.bluetooth.BluetoothClass.Device.AUDIO_VIDEO_HANDSFREE -> "earphones"
      android.bluetooth.BluetoothClass.Device.AUDIO_VIDEO_LOUDSPEAKER,
      android.bluetooth.BluetoothClass.Device.AUDIO_VIDEO_HIFI_AUDIO -> "speaker"
      android.bluetooth.BluetoothClass.Device.AUDIO_VIDEO_CAR_AUDIO -> "car-audio"
      android.bluetooth.BluetoothClass.Device.Major.PHONE -> "phone"
      android.bluetooth.BluetoothClass.Device.Major.COMPUTER -> "computer"
      else -> "unknown"
    }
  }

  private fun technologyForDeviceType(type: Int): String = when (type) {
    android.bluetooth.BluetoothDevice.DEVICE_TYPE_LE -> "ble"
    android.bluetooth.BluetoothDevice.DEVICE_TYPE_CLASSIC -> "classic"
    android.bluetooth.BluetoothDevice.DEVICE_TYPE_DUAL -> "dual"
    else -> "unknown"
  }

  private fun pairingStatus(bondState: Int): String = when (bondState) {
    android.bluetooth.BluetoothDevice.BOND_BONDED -> "paired"
    android.bluetooth.BluetoothDevice.BOND_NONE -> "notPaired"
    else -> "unknown"
  }

  private fun profileName(profile: Int): String = when (profile) {
    BluetoothProfile.A2DP -> "A2DP"
    BluetoothProfile.HEADSET -> "HEADSET"
    BluetoothProfile.HEALTH -> "HEALTH"
    BluetoothProfile.GATT -> "GATT"
    BluetoothProfile.GATT_SERVER -> "GATT_SERVER"
    BluetoothProfile.HEARING_AID -> "HEARING_AID"
    BluetoothProfile.LE_AUDIO -> "LE_AUDIO"
    else -> "PROFILE_$profile"
  }
}
`;

const connectedBluetoothPackageSource = `package ${packageName}

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

// Registers the system connected Bluetooth devices bridge with React Native.
class ConnectedBluetoothDevicesPackage : ReactPackage {
  override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> =
    listOf(ConnectedBluetoothDevicesModule(context))

  override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}
`;

module.exports = withConnectedBluetoothDevices;
