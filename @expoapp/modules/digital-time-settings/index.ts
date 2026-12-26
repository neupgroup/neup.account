import { NativeModule, requireNativeModule } from 'expo';

type DigitalTimeSettingsModuleType = NativeModule & {
  hasUsageAccess(): boolean;
  openUsageAccessSettings(): Promise<boolean>;
  queryUsageStats(startTimeMillis: number, endTimeMillis: number): Promise<NativeUsageEntry[]>;
  queryAppUsageDetails(packageName: string, startTimeMillis: number, endTimeMillis: number): Promise<NativeAppUsageDetails>;
};

export type NativeAppUsageDetails = {
  packageName: string;
  appName: string;
  durationSeconds: number;
  openCount: number;
  activeDays: number;
  lastUsedMillis: number;
};

export type NativeUsageEntry = {
  packageName: string;
  appName: string;
  dayStartMillis: number;
  dayEndMillis: number;
  durationSeconds: number;
};

// Loads the Android native bridge when the platform provides it.
function loadDigitalTimeSettingsModule() {
  try {
    return requireNativeModule<DigitalTimeSettingsModuleType>('DigitalTimeSettings');
  } catch {
    return null;
  }
}

const digitalTimeSettingsModule = loadDigitalTimeSettingsModule();

// Opens Android's system Usage Access settings page when available.
export async function openUsageAccessSettings() {
  if (!digitalTimeSettingsModule) {
    throw new Error('The Android Digital Time native module is missing from this build.');
  }

  return digitalTimeSettingsModule.openUsageAccessSettings();
}

// Returns whether Android has granted this app special Usage Access.
export function hasUsageAccess() {
  return digitalTimeSettingsModule?.hasUsageAccess() ?? false;
}

// Reads Android app foreground durations for the supplied time range.
export async function queryUsageStats(startTimeMillis: number, endTimeMillis: number) {
  if (!digitalTimeSettingsModule) {
    throw new Error('The Android Digital Time native module is missing from this build.');
  }

  return digitalTimeSettingsModule.queryUsageStats(startTimeMillis, endTimeMillis);
}

// Reads detailed Android usage metrics for a single app and time range.
export async function queryAppUsageDetails(packageName: string, startTimeMillis: number, endTimeMillis: number) {
  if (!digitalTimeSettingsModule) {
    throw new Error('The Android Digital Time native module is missing from this build.');
  }

  return digitalTimeSettingsModule.queryAppUsageDetails(packageName, startTimeMillis, endTimeMillis);
}
