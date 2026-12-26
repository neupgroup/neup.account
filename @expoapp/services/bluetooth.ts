import { BleManager } from 'react-native-ble-plx';
import type { Device } from 'react-native-ble-plx';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { NativeEventEmitter, NativeModules, Platform } from 'react-native';

let manager: BleManager | null = null;
const SAVED_DEVICES_KEY = '@neupapp/my-bluetooth-devices';
const SAVED_DEVICE_SCHEMA_VERSION = 2;

export type BluetoothTechnology = 'ble' | 'classic' | 'dual' | 'unknown';
export type BluetoothPairingStatus = 'paired' | 'notPaired' | 'unknown';
export type BluetoothConnectionStatus = 'connected' | 'disconnected' | 'unknown';
export type BluetoothConnectionSource = 'app' | 'system';

export type SavedBluetoothDevice = {
  identifier: string;
  id: string;
  name: string;
  lastUsedAt?: string | null;
  connectionSource?: BluetoothConnectionSource;
  pairedThroughApp?: boolean;
  deviceType?: BluetoothDeviceType;
  deviceClass?: number;
  bluetoothAddress: string | null;
  technology: BluetoothTechnology;
  supportedProfiles: string[];
  gattServiceUUIDs: string[];
  pairingStatus: BluetoothPairingStatus;
  connectionStatus: BluetoothConnectionStatus;
};

export type BluetoothDeviceType =
  | 'mouse' | 'keyboard' | 'controller' | 'earphones' | 'speaker'
  | 'car-audio' | 'phone' | 'computer' | 'peripheral' | 'unknown';

export type SystemConnectedBluetoothDevice = Omit<SavedBluetoothDevice, 'identifier'> & {
  profile: number;
};

type ConnectedBluetoothDevicesNativeModule = {
  getConnectedDevices(): Promise<SystemConnectedBluetoothDevice[]>;
  getPairedDevices(): Promise<Omit<SavedBluetoothDevice, 'identifier'>[]>;
  getPairingStatus(deviceId: string): Promise<BluetoothPairingStatus>;
  pairDevice(deviceId: string): Promise<boolean>;
  unpairDevice(deviceId: string): Promise<boolean>;
  startClassicDiscovery(): Promise<boolean>;
  stopClassicDiscovery(): Promise<boolean>;
  getDiscoveredClassicDevices(): Promise<SystemConnectedBluetoothDevice[]>;
  openBluetoothSettings(): Promise<boolean>;
};

// Starts native Android discovery for nearby classic Bluetooth devices.
export async function startClassicBluetoothDiscovery() {
  if (Platform.OS !== 'android') return false;
  const nativeModule = NativeModules.ConnectedBluetoothDevices as ConnectedBluetoothDevicesNativeModule | undefined;
  if (!nativeModule?.startClassicDiscovery) throw new Error('Classic Bluetooth discovery is unavailable in this build.');
  return nativeModule.startClassicDiscovery();
}

// Stops native Android classic Bluetooth discovery and releases its receiver.
export async function stopClassicBluetoothDiscovery() {
  if (Platform.OS !== 'android') return false;
  const nativeModule = NativeModules.ConnectedBluetoothDevices as ConnectedBluetoothDevicesNativeModule | undefined;
  if (!nativeModule?.stopClassicDiscovery) return false;
  return nativeModule.stopClassicDiscovery();
}

// Reads the classic Bluetooth devices discovered during the current scan.
export async function getDiscoveredClassicBluetoothDevices() {
  if (Platform.OS !== 'android') return [];
  const nativeModule = NativeModules.ConnectedBluetoothDevices as ConnectedBluetoothDevicesNativeModule | undefined;
  if (!nativeModule?.getDiscoveredClassicDevices) return [];
  return nativeModule.getDiscoveredClassicDevices();
}

// Subscribes to devices as Android discovers them in classic Bluetooth mode.
export function subscribeToClassicBluetoothDevices(onDevice: (device: SystemConnectedBluetoothDevice) => void) {
  if (Platform.OS !== 'android') return () => undefined;
  const nativeModule = NativeModules.ConnectedBluetoothDevices as ConnectedBluetoothDevicesNativeModule | undefined;
  if (!nativeModule) return () => undefined;
  const emitter = new NativeEventEmitter(nativeModule as never);
  const subscription = emitter.addListener('classicBluetoothDeviceFound', (device) => {
    onDevice(device as SystemConnectedBluetoothDevice);
  });
  return () => subscription.remove();
}

// Queries devices Android reports as connected through its Bluetooth profiles.
export async function getSystemConnectedBluetoothDevices(): Promise<SystemConnectedBluetoothDevice[]> {
  if (Platform.OS !== 'android') return [];
  const nativeModule = NativeModules.ConnectedBluetoothDevices as ConnectedBluetoothDevicesNativeModule | undefined;
  if (!nativeModule) throw new Error('System Bluetooth device access is unavailable in this build.');
  return nativeModule.getConnectedDevices();
}

// Queries devices paired with this Android phone, including classic HID devices.
export async function getSystemPairedBluetoothDevices(): Promise<SavedBluetoothDevice[]> {
  if (Platform.OS !== 'android') return [];
  const nativeModule = NativeModules.ConnectedBluetoothDevices as ConnectedBluetoothDevicesNativeModule | undefined;
  if (!nativeModule) throw new Error('System Bluetooth device access is unavailable in this build.');
  return (await nativeModule.getPairedDevices()).map((device) => createBluetoothDeviceRecord(device));
}

// Reads Android's current bond state for a BLE device without treating GATT connection as pairing.
export async function getBluetoothPairingStatus(deviceId: string): Promise<BluetoothPairingStatus> {
  if (Platform.OS !== 'android') return 'unknown';
  const nativeModule = NativeModules.ConnectedBluetoothDevices as ConnectedBluetoothDevicesNativeModule | undefined;
  if (!nativeModule) return 'unknown';
  try {
    return await nativeModule.getPairingStatus(deviceId);
  } catch (error) {
    console.warn('[Bluetooth] Could not read device pairing status:', error);
    return 'unknown';
  }
}

// Reads Android's bond state without suppressing native errors during a pairing attempt.
export async function getBluetoothPairingStatusForPairing(deviceId: string): Promise<BluetoothPairingStatus> {
  if (Platform.OS !== 'android') return 'unknown';
  const nativeModule = NativeModules.ConnectedBluetoothDevices as ConnectedBluetoothDevicesNativeModule | undefined;
  if (!nativeModule) throw new Error('System Bluetooth pairing status is unavailable in this build.');
  return nativeModule.getPairingStatus(deviceId);
}

// Requests Android system pairing, which displays its native confirmation flow when required.
export async function pairBluetoothDevice(deviceId: string): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  const nativeModule = NativeModules.ConnectedBluetoothDevices as ConnectedBluetoothDevicesNativeModule | undefined;
  if (!nativeModule) throw new Error('System Bluetooth pairing is unavailable in this build.');
  if (typeof nativeModule.pairDevice !== 'function') {
    const methods = Object.keys(nativeModule).sort().join(', ') || '(none exposed)';
    throw new Error(
      `This Android build does not include the Bluetooth pairing bridge (pairDevice is missing; exposed methods: ${methods}). Rebuild and reinstall the app.`,
    );
  }
  return nativeModule.pairDevice(deviceId);
}

// Removes an Android system bond using the native Bluetooth device API.
export async function unpairBluetoothDevice(deviceId: string): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  const nativeModule = NativeModules.ConnectedBluetoothDevices as ConnectedBluetoothDevicesNativeModule | undefined;
  if (!nativeModule || typeof nativeModule.unpairDevice !== 'function') {
    throw new Error('System Bluetooth unpairing is unavailable in this build. Rebuild and reinstall the app.');
  }
  return nativeModule.unpairDevice(deviceId);
}

// Opens Android's Bluetooth settings for system-managed profile connections.
export async function openSystemBluetoothSettings() {
  if (Platform.OS !== 'android') return false;
  const nativeModule = NativeModules.ConnectedBluetoothDevices as ConnectedBluetoothDevicesNativeModule | undefined;
  if (!nativeModule) return false;
  return nativeModule.openBluetoothSettings();
}

// Returns the shared BLE manager, creating its native client when first needed.
export function getBluetoothManager() {
  if (!manager) manager = new BleManager();
  return manager;
}

// Returns an existing manager without initializing the Bluetooth native module.
export function getExistingBluetoothManager() {
  return manager;
}

// Reads all Bluetooth devices saved by the app from persistent storage.
export async function getSavedBluetoothDevices(): Promise<SavedBluetoothDevice[]> {
  const savedValue = await AsyncStorage.getItem(SAVED_DEVICES_KEY);
  if (!savedValue) return [];

  const parsedValue: unknown = JSON.parse(savedValue);
  const rawDevices = Array.isArray(parsedValue)
    ? parsedValue
    : isRecord(parsedValue) && Array.isArray(parsedValue.devices)
      ? parsedValue.devices
      : [];
  const devices = rawDevices
    .filter(isLegacyBluetoothDevice)
    .map((device) => createBluetoothDeviceRecord(device));

  // Upgrades legacy name-and-ID records to the versioned device record shape once.
  if (Array.isArray(parsedValue) || !isRecord(parsedValue) || parsedValue.version !== SAVED_DEVICE_SCHEMA_VERSION) {
    await writeBluetoothDevices(devices);
  }
  return devices;
}

// Builds a BLE device record from scan metadata and discovered GATT services.
export function createBleDeviceRecord(
  device: Pick<Device, 'id' | 'name' | 'localName'>,
  options: {
    gattServiceUUIDs?: string[];
    connectionStatus?: BluetoothConnectionStatus;
    lastUsedAt?: string | null;
    connectionSource?: BluetoothConnectionSource;
    pairedThroughApp?: boolean;
  } = {},
) {
  return createBluetoothDeviceRecord({
    id: device.id,
    name: device.name?.trim() || device.localName?.trim() || 'Unnamed Bluetooth device',
    deviceType: 'unknown',
    lastUsedAt: options.lastUsedAt,
    connectionSource: options.connectionSource,
    pairedThroughApp: options.pairedThroughApp,
    bluetoothAddress: Platform.OS === 'android' ? inferBluetoothAddress(device.id) : null,
    technology: 'ble',
    supportedProfiles: ['GATT'],
    gattServiceUUIDs: options.gattServiceUUIDs || [],
    pairingStatus: 'unknown',
    connectionStatus: options.connectionStatus || 'unknown',
  });
}

// Persists the app's complete saved Bluetooth device list.
export async function saveBluetoothDevices(devices: SavedBluetoothDevice[]) {
  await writeBluetoothDevices(devices.map((device) => createBluetoothDeviceRecord(device)));
}

// Removes one saved device by its app-owned identity without affecting other records.
export async function removeSavedBluetoothDevice(identifier: string) {
  const devices = await getSavedBluetoothDevices();
  const remainingDevices = devices.filter((device) => device.identifier !== identifier);
  await saveBluetoothDevices(remainingDevices);
  return remainingDevices.length !== devices.length;
}

// Creates a complete record while preserving unknown platform-specific information honestly.
export function createBluetoothDeviceRecord(
  device: Partial<SavedBluetoothDevice> & Pick<SavedBluetoothDevice, 'id' | 'name'>,
): SavedBluetoothDevice {
  const address = device.bluetoothAddress ?? inferBluetoothAddress(device.id);
  return {
    identifier: device.identifier || createLocalDeviceIdentifier(),
    id: device.id,
    name: device.name || 'Unnamed Bluetooth device',
    lastUsedAt: device.lastUsedAt || null,
    connectionSource: device.connectionSource,
    pairedThroughApp: device.pairedThroughApp,
    deviceType: device.deviceType || 'unknown',
    deviceClass: device.deviceClass,
    bluetoothAddress: address,
    technology: device.technology || 'unknown',
    supportedProfiles: device.supportedProfiles || [],
    gattServiceUUIDs: device.gattServiceUUIDs || [],
    pairingStatus: device.pairingStatus || 'unknown',
    connectionStatus: device.connectionStatus || 'unknown',
  };
}

// Writes the current versioned storage envelope without re-reading it.
async function writeBluetoothDevices(devices: SavedBluetoothDevice[]) {
  await AsyncStorage.setItem(SAVED_DEVICES_KEY, JSON.stringify({
    version: SAVED_DEVICE_SCHEMA_VERSION,
    devices,
  }));
}

// Generates a stable-shaped app-local UUID for cross-platform device identity.
function createLocalDeviceIdentifier() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16);
    const value = character === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

// Identifies Android Bluetooth MAC addresses without assuming every platform ID is an address.
function inferBluetoothAddress(id: string) {
  return /^[0-9a-f]{2}(:[0-9a-f]{2}){5}$/i.test(id) ? id : null;
}

// Validates legacy saved entries before they are upgraded.
function isLegacyBluetoothDevice(device: unknown): device is Pick<SavedBluetoothDevice, 'id' | 'name'> & Partial<SavedBluetoothDevice> {
  return isRecord(device) && typeof device.id === 'string' && typeof device.name === 'string';
}

// Narrows unknown JSON values to a plain object.
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// Writes the persistent device list to the native console for diagnostics.
export async function logSavedBluetoothDevices(context: string) {
  try {
    const devices = await getSavedBluetoothDevices();
    console.info(`[Bluetooth] Saved devices (${context}):`, devices);
    return devices;
  } catch (error) {
    console.error(`[Bluetooth] Could not read saved devices (${context}):`, error);
    return [];
  }
}
