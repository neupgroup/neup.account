import { Alert, Linking, PermissionsAndroid, Platform } from 'react-native';
import WifiManager from 'react-native-wifi-reborn';

export type SavedWifi = {
  id: string;
  ssid: string;
  isOpen: boolean;
  password?: string;
};

export type NearbyWifi = {
  SSID: string;
  BSSID: string;
  level: number;
  capabilities: string;
};

let savedWifiMemory: SavedWifi[] = [];

// Requests Android's location permission required by the native Wi-Fi module.
export async function requestWifiPermission() {
  if (Platform.OS !== 'android') return true;

  const permission = PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION;
  if (await PermissionsAndroid.check(permission)) return true;

  const result = await PermissionsAndroid.request(permission, {
    title: 'Allow Wi-Fi access',
    message: 'NeupApp needs this permission to connect to a Wi-Fi network you choose.',
    buttonPositive: 'Continue',
    buttonNegative: 'Not now',
  });
  return result === PermissionsAndroid.RESULTS.GRANTED;
}

// Scans for nearby Wi-Fi access points on Android after the user starts a scan.
export async function scanNearbyWifis() {
  if (Platform.OS !== 'android') return [] as NearbyWifi[];
  if (!WifiManager) throw new Error('nativeModuleUnavailable');
  const allowed = await requestWifiPermission();
  if (!allowed) throw new Error('locationPermissionMissing');
  return WifiManager.reScanAndLoadWifiList();
}

// Loads Wi-Fi entries held in app memory for this running session.
export async function loadSavedWifis() {
  return [...savedWifiMemory];
}

// Saves a network label and password in app memory until the app closes.
export async function persistWifi(savedWifi: SavedWifi, password: string, currentWifis: SavedWifi[]) {
  const wifiToSave = savedWifi.isOpen ? savedWifi : { ...savedWifi, password };
  const nextWifis = [wifiToSave, ...currentWifis.filter((wifi) => wifi.ssid !== savedWifi.ssid)];
  savedWifiMemory = nextWifis;
  return [...savedWifiMemory];
}

// Sends an Android network suggestion or asks iOS to join for this app session.
export async function requestWifiConnection(savedWifi: SavedWifi, password: string) {
  if (!WifiManager) throw new Error('nativeModuleUnavailable');

  if (Platform.OS === 'android') {
    await WifiManager.suggestWifiNetwork([{
      ssid: savedWifi.ssid,
      password: savedWifi.isOpen ? '' : password,
      isWpa3: false,
      isAppInteractionRequired: false,
    }]);
    return 'Android accepted the network suggestion. Approve NeupApp for Wi-Fi control if prompted; Android chooses when to connect.';
  }

  await WifiManager.connectToProtectedSSIDOnce(
    savedWifi.ssid,
    savedWifi.isOpen ? null : password,
    false,
    true,
  );
  return 'Connected for this app session. iOS may ask you to approve the connection.';
}

// Retrieves one app-managed password from its local Wi-Fi entry.
export async function getWifiPassword(savedWifi: SavedWifi) {
  if (savedWifi.isOpen) return '';
  return savedWifi.password ?? null;
}

// Removes an app-managed Wi-Fi entry from app memory.
export async function deleteSavedWifi(savedWifi: SavedWifi, currentWifis: SavedWifi[]) {
  const nextWifis = currentWifis.filter((wifi) => wifi.id !== savedWifi.id);
  savedWifiMemory = nextWifis;
  return [...savedWifiMemory];
}

// Opens Android Wi-Fi settings to view or share saved system networks.
export async function openSavedWifiSettings() {
  if (Platform.OS !== 'android') return;
  try {
    await Linking.sendIntent('android.settings.WIFI_SAVED_NETWORK_SETTINGS');
  } catch {
    try {
      await Linking.sendIntent('android.settings.WIFI_SETTINGS');
    } catch {
      Alert.alert('Wi-Fi settings unavailable', 'Open your device Settings and choose Wi-Fi.');
    }
  }
}

// Converts native Wi-Fi errors into helpful, non-technical page messages.
export function connectionErrorMessage(error: unknown) {
  const errorText = error instanceof Error ? error.message : String(error);
  if (errorText.includes('nativeModuleUnavailable')) {
    return 'Wi-Fi connections need the installed native development build; Expo Go does not include this feature.';
  }
  if (errorText.includes('locationPermissionMissing')) {
    return 'Allow location access in app permissions, then try again.';
  }
  if (errorText.includes('locationServicesOff')) {
    return 'Turn on device location services, then try again.';
  }
  if (errorText.includes('userDenied')) {
    return 'The connection request was declined on the device.';
  }
  if (errorText.includes('authenticationErrorOccurred')) {
    return 'The network password may be incorrect. Add the network again to update it.';
  }
  return 'Could not add or connect to this network. Check the network details and try again.';
}

// Creates an app-managed network record with a unique local ID.
export function createSavedWifi(ssid: string, isOpen: boolean): SavedWifi {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    ssid: ssid.trim(),
    isOpen,
  };
}

