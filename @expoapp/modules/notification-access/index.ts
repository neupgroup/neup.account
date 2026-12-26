import { NativeModule, requireNativeModule } from 'expo';

type NotificationAccessModuleType = NativeModule & {
  hasNotificationAccess(): boolean;
  openNotificationAccessSettings(): Promise<boolean>;
};

// Resolves Android's notification access bridge when a feature requests it.
function getNotificationAccessModule() {
  try {
    return requireNativeModule<NotificationAccessModuleType>('NotificationAccess');
  } catch (error) {
    const details = error instanceof Error ? ` ${error.message}` : '';
    throw new Error(`The Android notification access module is missing from this build.${details}`);
  }
}

// Opens Android's notification listener access settings when available.
export async function openNotificationAccessSettings() {
  return getNotificationAccessModule().openNotificationAccessSettings();
}

// Returns whether Android has granted notification listener access to this app.
export function hasNotificationAccess() {
  try {
    return getNotificationAccessModule().hasNotificationAccess();
  } catch {
    return null;
  }
}
