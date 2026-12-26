import { CollapsibleHeaderScrollView } from '../../components/layout/collapsible-header-scroll-view';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { NativeModules, PermissionsAndroid, Platform, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BottomSheet } from '../../components/ui/bottom-sheet';
import { Text } from '@neup/components/ui/text';
import { getUserDevices, type UserDevice } from '../../services/my-devices';

type BatteryInfo = { level: number; isCharging: boolean };
type VolumeInfo = { current: number; maximum: number };
type DeviceStatus = {
  volumes: Record<string, VolumeInfo>;
  ringerMode: 'silent' | 'vibrate' | 'normal' | null;
  wifiConnected: boolean;
  mobileDataConnected: boolean;
  gpsEnabled: boolean;
};
type DeviceLocation = { latitude: number; longitude: number; timestamp: number; accuracyMeters: number };
type DeviceNativeModule = {
  getBatteryInfo(): Promise<BatteryInfo>;
  getDeviceStatus?: () => Promise<DeviceStatus>;
  getCurrentDeviceLocation?: () => Promise<DeviceLocation | null>;
  ringDevice?: () => Promise<boolean>;
};

// Shows live system details and controls for a device the user has added.
export default function UserDeviceDetailsPage() {
  const router = useRouter();
  const { identifier } = useLocalSearchParams<{ identifier: string }>();
  const [device, setDevice] = useState<UserDevice | null>(null);
  const [battery, setBattery] = useState<BatteryInfo | null>(null);
  const [status, setStatus] = useState<DeviceStatus | null>(null);
  const [location, setLocation] = useState<DeviceLocation | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRinging, setIsRinging] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // Loads this device's saved record and the current local system readings.
  const loadDevice = useCallback(async () => {
    setIsLoading(true);
    try {
      const devices = await getUserDevices();
      const foundDevice = devices.find((entry) => entry.identifier === identifier) ?? null;
      setDevice(foundDevice);
      if (!foundDevice) return;

      const nativeModule = getDeviceNativeModule();
      setBattery(nativeModule ? await nativeModule.getBatteryInfo().catch(() => null) : null);
      setStatus(nativeModule?.getDeviceStatus ? await nativeModule.getDeviceStatus().catch(() => null) : null);
    } catch {
      setMessage('Device information could not be loaded.');
    } finally {
      setIsLoading(false);
    }
  }, [identifier]);

  useFocusEffect(useCallback(() => {
    void loadDevice();
  }, [loadDevice]));

  // Requests location permission and reads the device's last known coordinates.
  async function showDeviceLocation() {
    if (Platform.OS === 'android') {
      const permission = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION, {
        title: 'Allow device location',
        message: 'Location access is used only to show this device’s last known position here.',
        buttonPositive: 'Allow',
        buttonNegative: 'Not now',
      });
      if (permission !== PermissionsAndroid.RESULTS.GRANTED) {
        setMessage('Location permission was not granted.');
        return;
      }
    }
    const nativeModule = getDeviceNativeModule();
    if (!nativeModule?.getCurrentDeviceLocation) {
      setMessage('Location details require the latest app build.');
      return;
    }
    try {
      const currentLocation = await nativeModule.getCurrentDeviceLocation();
      setLocation(currentLocation);
      setMessage(currentLocation ? null : 'No last known location is available yet.');
    } catch {
      setMessage('The device location could not be read.');
    }
  }

  // Starts a brief native alert tone that can sound while the device ringer is silent.
  async function ringThisDevice() {
    const nativeModule = getDeviceNativeModule();
    if (!nativeModule?.ringDevice) {
      setMessage('Ring this device is unavailable in this app build.');
      return;
    }
    setIsRinging(true);
    try {
      await nativeModule.ringDevice();
      setMessage('This device is ringing for 10 seconds.');
    } catch {
      setMessage('Could not ring this device. Check the alarm volume and Do Not Disturb settings.');
    } finally {
      setIsRinging(false);
    }
  }

  const isCurrentPlatform = device?.platform.toLowerCase() === Platform.OS.toLowerCase()
    || (device?.platform === 'iOS' && Platform.OS === 'ios');

  return (
    <SafeAreaView edges={[]} style={styles.screen}>
      <CollapsibleHeaderScrollView
        header={(
          <View style={styles.header}>
            <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()}>
              <Text name="title2" style={styles.backIcon}>‹</Text>
            </Pressable>
            <Text name="title" style={styles.headerTitle}>Device details</Text>
          </View>
        )}
        contentContainerStyle={styles.content}
      >
        {isLoading ? <Text name="regular" style={styles.message}>Loading device details…</Text> : !device ? (
          <Text name="regular" style={styles.message}>This device is not in your saved devices.</Text>
        ) : (
          <>
            <View style={styles.heroCard}>
              <View style={styles.heroIcon}><Text name="regular" style={styles.heroGlyph}>▣</Text></View>
              <Text name="title2" style={styles.deviceName}>{device.name}</Text>
              <Text name="regular" style={styles.deviceSubtitle}>{device.platform} · {device.model}</Text>
              {!isCurrentPlatform ? <Text name="regular" style={styles.message}>Live readings are available only from this device.</Text> : null}
            </View>

            <Text name="title3" style={styles.sectionTitle}>Battery</Text>
            <View style={styles.statusCard}>
              <StatusLine label="Charge" value={battery ? `${Math.round(battery.level * 100)}%` : 'Unavailable'} />
              <StatusLine label="Power" value={battery ? battery.isCharging ? 'Charging' : 'On battery' : 'Unavailable'} />
            </View>

            <Text name="title3" style={styles.sectionTitle}>Sound</Text>
            <View style={styles.statusCard}>
              <StatusLine label="Silence status" value={status?.ringerMode ? capitalize(status.ringerMode) : Platform.OS === 'ios' ? 'Not exposed by iOS' : 'Unavailable'} />
              <Text name="regular" style={styles.subsectionLabel}>Volume levels</Text>
              {status?.volumes ? Object.entries(status.volumes).map(([key, volume]) => (
                <StatusLine key={key} label={capitalize(key)} value={`${volume.current} / ${volume.maximum}`} />
              )) : <StatusLine label="Volume" value="Unavailable" />}
              <Pressable accessibilityRole="button" disabled={isRinging} onPress={() => void ringThisDevice()} style={[styles.primaryButton, isRinging && styles.buttonDisabled]}>
                <Text name="regular" style={styles.primaryButtonText}>{isRinging ? 'Ringing…' : 'Ring this device, even on silent'}</Text>
              </Pressable>
              <Text name="regular" style={styles.footnote}>On Android, alarm volume and Do Not Disturb can still affect audibility.</Text>
            </View>

            <Text name="title3" style={styles.sectionTitle}>Network</Text>
            <View style={styles.statusCard}>
              <StatusLine label="Wi-Fi" value={status ? status.wifiConnected ? 'Connected' : 'Not connected' : 'Unavailable'} />
              <StatusLine label="Mobile data" value={status ? status.mobileDataConnected ? 'Connected' : 'Not connected' : 'Unavailable'} />
            </View>

            <Text name="title3" style={styles.sectionTitle}>Location</Text>
            <View style={styles.statusCard}>
              <StatusLine label="GPS" value={status ? status.gpsEnabled ? 'On' : 'Off' : 'Unavailable'} />
              {location ? (
                <>
                  <StatusLine label="Latitude" value={location.latitude.toFixed(5)} />
                  <StatusLine label="Longitude" value={location.longitude.toFixed(5)} />
                  <StatusLine label="Accuracy" value={`±${Math.round(location.accuracyMeters)} m`} />
                  <Text name="regular" style={styles.footnote}>Last known position: {new Date(location.timestamp).toLocaleString()}</Text>
                </>
              ) : null}
              <Pressable accessibilityRole="button" onPress={() => void showDeviceLocation()} style={styles.secondaryButton}>
                <Text name="regular" style={styles.secondaryButtonText}>{location ? 'Refresh location' : 'Show where this device is'}</Text>
              </Pressable>
            </View>
          </>
        )}
      </CollapsibleHeaderScrollView>
      <BottomSheet visible={Boolean(message)} onClose={() => setMessage(null)}>
        <Text name="title3" style={styles.messageSheetTitle}>Device status</Text>
        <Text name="regular" style={styles.messageSheetText}>{message}</Text>
        <Pressable accessibilityRole="button" onPress={() => setMessage(null)} style={styles.primaryButton}>
          <Text name="regular" style={styles.primaryButtonText}>Done</Text>
        </Pressable>
      </BottomSheet>
    </SafeAreaView>
  );
}

// Selects the platform's local system information bridge.
function getDeviceNativeModule() {
  return (NativeModules.ConnectedBluetoothDevices || NativeModules.DeviceBattery) as DeviceNativeModule | undefined;
}

// Displays one labeled live device reading.
function StatusLine({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.statusLine}>
      <Text name="regular" style={styles.statusLabel}>{label}</Text>
      <Text name="title3" style={styles.statusValue}>{value}</Text>
    </View>
  );
}

// Capitalizes a compact status or stream label for display.
function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f7f9f7' },
  header: { height: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 24 },
  backIcon: { color: '#173d35', fontSize: 32, lineHeight: 38 },
  headerTitle: { color: '#173d35' },
  content: { paddingHorizontal: 22, paddingTop: 14, paddingBottom: 36 },
  heroCard: { alignItems: 'center', padding: 22, borderRadius: 22, backgroundColor: '#fff' },
  heroIcon: { width: 58, height: 58, alignItems: 'center', justifyContent: 'center', borderRadius: 19, backgroundColor: '#eaf2e3' },
  heroGlyph: { color: '#173d35', fontSize: 28 },
  deviceName: { color: '#173d35', marginTop: 12 },
  deviceSubtitle: { color: '#82918a', fontSize: 12, marginTop: 4 },
  sectionTitle: { color: '#173d35', marginTop: 22, marginBottom: 9 },
  statusCard: { paddingHorizontal: 16, paddingVertical: 4, borderRadius: 18, backgroundColor: '#fff' },
  statusLine: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#edf1ed' },
  statusLabel: { color: '#70817c', fontSize: 12 },
  statusValue: { color: '#173d35', fontSize: 13, textAlign: 'right' },
  subsectionLabel: { color: '#173d35', fontSize: 11, fontWeight: '600', marginTop: 12 },
  primaryButton: { minHeight: 46, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, marginTop: 14, borderRadius: 13, backgroundColor: '#173d35' },
  primaryButtonText: { color: '#fff', fontSize: 12, textAlign: 'center' },
  buttonDisabled: { opacity: 0.55 },
  secondaryButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, marginTop: 14, borderRadius: 13, backgroundColor: '#eaf2e3' },
  secondaryButtonText: { color: '#173d35', fontSize: 12 },
  footnote: { color: '#899891', fontSize: 10, lineHeight: 15, marginTop: 9 },
  message: { color: '#70817c', fontSize: 12, lineHeight: 18, marginTop: 10, textAlign: 'center' },
  messageSheetTitle: { color: '#173d35', textAlign: 'center', marginTop: 10 },
  messageSheetText: { color: '#70817c', fontSize: 13, lineHeight: 18, textAlign: 'center', marginTop: 8 },
});
