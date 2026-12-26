import { CollapsibleHeaderScrollView } from '../components/layout/collapsible-header-scroll-view';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { NativeModules, Platform, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '@neup/components/ui/text';
import { addCurrentDevice as persistCurrentDevice, getCurrentDeviceIdentifier, getUserDevices, removeUserDevice, type UserDevice } from '../services/my-devices';

type DeviceBatteryModule = {
  getBatteryInfo(): Promise<{ level: number; isCharging: boolean } | null>;
};

// Shows the current phone and devices the user has added to their personal list.
export default function MyDevicesPage() {
  const router = useRouter();
  const [currentDeviceId, setCurrentDeviceId] = useState<string | null>(null);
  const [savedDevices, setSavedDevices] = useState<UserDevice[]>([]);
  const [battery, setBattery] = useState<{ level: number; isCharging: boolean } | null>(null);
  const [message, setMessage] = useState('');

  // Loads locally saved device records and the current phone battery state.
  const loadDevices = useCallback(async () => {
    try {
      const [currentId, devices] = await Promise.all([
        getCurrentDeviceIdentifier(),
        getUserDevices(),
      ]);
      setCurrentDeviceId(currentId);
      setSavedDevices(devices);

      const batteryModule = (
        NativeModules.ConnectedBluetoothDevices || NativeModules.DeviceBattery
      ) as DeviceBatteryModule | undefined;
      setBattery(batteryModule ? await batteryModule.getBatteryInfo().catch(() => null) : null);
    } catch {
      setMessage('Device information could not be loaded.');
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void loadDevices();
  }, [loadDevices]));

  // Adds this phone to the user's locally saved device list.
  async function addCurrentDevice() {
    if (!currentDeviceId) return;
    try {
      const nextDevices = await persistCurrentDevice(currentDeviceId, savedDevices);
      setSavedDevices(nextDevices);
      setMessage('This device has been added.');
    } catch {
      setMessage('This device could not be added. Please try again.');
    }
  }

  // Removes a locally saved device record from the user's list.
  async function removeDevice(deviceId: string) {
    try {
      const nextDevices = await removeUserDevice(deviceId, savedDevices);
      setSavedDevices(nextDevices);
      setMessage('Device removed from your list.');
    } catch {
      setMessage('Device could not be removed. Please try again.');
    }
  }

  const currentDeviceAdded = savedDevices.some((device) => device.identifier === currentDeviceId);
  const currentDeviceName = savedDevices.find((device) => device.identifier === currentDeviceId)?.name || 'This device';

  return (
    <SafeAreaView edges={[]} style={styles.screen}>
      <CollapsibleHeaderScrollView
        header={(
          <View style={styles.header}>
            <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()}>
              <Text name="title2" style={styles.backIcon}>‹</Text>
            </Pressable>
            <Text name="title" style={styles.title}>My devices</Text>
          </View>
        )}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Text name="regular" style={styles.intro}>Add your devices to see their details together.</Text>

        <Text name="title3" style={styles.sectionTitle}>This device</Text>
        <View style={styles.currentDeviceCard}>
          <View style={styles.deviceIcon}><Text name="regular" style={styles.deviceGlyph}>▣</Text></View>
          <View style={styles.deviceCopy}>
            <Text name="title3" style={styles.deviceName}>{currentDeviceName}</Text>
            <Text name="regular" style={styles.deviceDetail}>{Platform.OS.toUpperCase()} · {Platform.constants?.Model || 'Phone'}</Text>
          </View>
          <View style={styles.batteryBadge}>
            <Text name="regular" style={styles.batteryText}>{battery ? `${Math.round(battery.level * 100)}%` : '—'}</Text>
          </View>
          <Text name="regular" style={styles.chargingText}>
            {battery ? battery.isCharging ? 'Charging' : 'Battery' : 'Charge unavailable'}
          </Text>
          <Pressable
            accessibilityRole="button"
            disabled={currentDeviceAdded || !currentDeviceId}
            onPress={() => void addCurrentDevice()}
            style={[styles.addButton, (currentDeviceAdded || !currentDeviceId) && styles.addButtonDisabled]}
          >
            <Text name="regular" style={styles.addButtonText}>{currentDeviceAdded ? 'Added' : 'Add this device'}</Text>
          </Pressable>
        </View>

        <View style={styles.sectionHeading}>
          <Text name="title3" style={styles.sectionTitle}>Your devices</Text>
          <Text name="regular" style={styles.deviceCount}>{savedDevices.length}</Text>
        </View>
        {savedDevices.length ? savedDevices.map((device) => (
          <View key={device.identifier} style={styles.savedDeviceCard}>
            <Pressable onPress={() => router.push(`/devices/${encodeURIComponent(device.identifier)}`)} style={styles.savedDevicePressable}>
              <View style={styles.deviceIcon}><Text name="regular" style={styles.deviceGlyph}>▣</Text></View>
              <View style={styles.deviceCopy}>
                <Text name="title3" style={styles.deviceName}>{device.name}</Text>
                <Text name="regular" style={styles.deviceDetail}>{device.platform} · {device.model}</Text>
                {device.identifier === currentDeviceId && battery ? (
                  <Text name="regular" style={styles.savedBattery}>{Math.round(battery.level * 100)}% · {battery.isCharging ? 'Charging' : 'On battery'}</Text>
                ) : null}
              </View>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => void removeDevice(device.identifier)} style={styles.removeButton}>
              <Text name="regular" style={styles.removeButtonText}>Remove</Text>
            </Pressable>
          </View>
        )) : (
          <View style={styles.emptyCard}>
            <Text name="regular" style={styles.emptyText}>Devices you add will appear here.</Text>
          </View>
        )}

        <Pressable accessibilityRole="button" onPress={() => router.push('/bluetooth-devices')} style={styles.bluetoothButton}>
          <View style={styles.bluetoothIcon}><Text name="regular" style={styles.bluetoothGlyph}>⌁</Text></View>
          <View style={styles.bluetoothCopy}>
            <Text name="title3" style={styles.bluetoothTitle}>Find Bluetooth devices</Text>
            <Text name="regular" style={styles.bluetoothDescription}>Search nearby accessories and manage paired devices.</Text>
          </View>
          <Text name="regular" style={styles.bluetoothArrow}>›</Text>
        </Pressable>

        {message ? <Text name="regular" style={styles.message}>{message}</Text> : null}
      </CollapsibleHeaderScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f7f9f7' },
  header: { height: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 24 },
  backIcon: { color: '#173d35', fontSize: 32, lineHeight: 38 },
  title: { color: '#173d35' },
  content: { paddingHorizontal: 24, paddingTop: 16, paddingBottom: 36 },
  intro: { color: '#70817c', fontSize: 13, lineHeight: 19, marginBottom: 24 },
  sectionTitle: { color: '#173d35' },
  currentDeviceCard: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', padding: 16, marginTop: 11, borderRadius: 20, backgroundColor: '#fff' },
  deviceIcon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: '#eaf2e3' },
  deviceGlyph: { color: '#173d35', fontSize: 23 },
  deviceCopy: { flex: 1, minWidth: 120, marginLeft: 12 },
  deviceName: { color: '#173d35', fontSize: 14 },
  deviceDetail: { color: '#82918a', fontSize: 11, marginTop: 4 },
  batteryBadge: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: 12, backgroundColor: '#edf4e9' },
  batteryText: { color: '#173d35', fontSize: 12 },
  chargingText: { width: '100%', color: '#70817c', fontSize: 11, marginTop: 14 },
  addButton: { minHeight: 42, width: '100%', alignItems: 'center', justifyContent: 'center', marginTop: 13, borderRadius: 13, backgroundColor: '#173d35' },
  addButtonDisabled: { backgroundColor: '#e6ede7' },
  addButtonText: { color: '#fff', fontSize: 12 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 28 },
  deviceCount: { color: '#8a9993', fontSize: 12 },
  savedDeviceCard: { minHeight: 76, flexDirection: 'row', alignItems: 'center', padding: 13, marginTop: 10, borderRadius: 17, backgroundColor: '#fff' },
  savedDevicePressable: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  savedBattery: { color: '#4d7650', fontSize: 11, marginTop: 5 },
  removeButton: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10, backgroundColor: '#f2f5f2' },
  removeButtonText: { color: '#70817c', fontSize: 10 },
  emptyCard: { padding: 17, marginTop: 10, borderRadius: 16, backgroundColor: '#fff' },
  emptyText: { color: '#899891', fontSize: 12, textAlign: 'center' },
  bluetoothButton: { flexDirection: 'row', alignItems: 'center', padding: 14, marginTop: 28, borderRadius: 17, backgroundColor: '#eaf2e3' },
  bluetoothIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: '#dcebd3' },
  bluetoothGlyph: { color: '#173d35', fontSize: 25 },
  bluetoothCopy: { flex: 1, marginLeft: 12 },
  bluetoothTitle: { color: '#173d35', fontSize: 13 },
  bluetoothDescription: { color: '#70817c', fontSize: 10, lineHeight: 14, marginTop: 4 },
  bluetoothArrow: { color: '#70817c', fontSize: 25, marginLeft: 8 },
  message: { color: '#52635d', fontSize: 12, marginTop: 16 },
});
