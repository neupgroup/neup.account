import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

const CURRENT_DEVICE_ID_KEY = '@neupapp/current-device-id';
const ADDED_DEVICES_KEY = '@neupapp/my-devices';

export type UserDevice = {
  identifier: string;
  name: string;
  platform: string;
  model: string;
  addedAt: string;
};

// Returns a stable app-local identifier for this installation.
export async function getCurrentDeviceIdentifier() {
  const existingId = await AsyncStorage.getItem(CURRENT_DEVICE_ID_KEY);
  if (existingId) return existingId;
  const identifier = createDeviceIdentifier();
  await AsyncStorage.setItem(CURRENT_DEVICE_ID_KEY, identifier);
  return identifier;
}

// Reads the devices the user has added on this installation.
export async function getUserDevices(): Promise<UserDevice[]> {
  const value = await AsyncStorage.getItem(ADDED_DEVICES_KEY);
  if (!value) return [];
  const parsed: unknown = JSON.parse(value);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((record): record is Record<string, unknown> => typeof record === 'object' && record !== null)
    .map((record) => ({
      identifier: String(record.identifier ?? record.id ?? ''),
      name: String(record.name ?? 'This device'),
      platform: String(record.platform ?? 'Unknown'),
      model: String(record.model ?? 'Device model unavailable'),
      addedAt: String(record.addedAt ?? new Date(0).toISOString()),
    }))
    .filter((device) => device.identifier.length > 0);
}

// Adds the current phone to the local devices list exactly once.
export async function addCurrentDevice(identifier: string, existingDevices: UserDevice[]) {
  const device: UserDevice = {
    identifier,
    name: Constants.deviceName?.trim() || 'This device',
    platform: Platform.OS === 'ios' ? 'iOS' : Platform.OS === 'android' ? 'Android' : Platform.OS,
    model: Platform.constants?.Model || 'Device model unavailable',
    addedAt: new Date().toISOString(),
  };
  const devices = [device, ...existingDevices.filter((saved) => saved.identifier !== identifier)];
  await AsyncStorage.setItem(ADDED_DEVICES_KEY, JSON.stringify(devices));
  return devices;
}

// Removes a user device from the local devices list.
export async function removeUserDevice(identifier: string, existingDevices: UserDevice[]) {
  const devices = existingDevices.filter((device) => device.identifier !== identifier);
  await AsyncStorage.setItem(ADDED_DEVICES_KEY, JSON.stringify(devices));
  return devices;
}

// Creates a UUID-shaped local identifier for a device installation.
function createDeviceIdentifier() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16);
    const value = character === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}
