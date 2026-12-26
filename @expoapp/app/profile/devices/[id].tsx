import { CollapsibleHeaderScrollView } from '../../../components/layout/collapsible-header-scroll-view';
import { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import type { Device } from 'react-native-ble-plx';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '@neup/components/ui/text';
import {
  getBluetoothPairingStatus,
  getExistingBluetoothManager,
  getSavedBluetoothDevices,
  getSystemConnectedBluetoothDevices,
  getSystemPairedBluetoothDevices,
  unpairBluetoothDevice,
  removeSavedBluetoothDevice,
  saveBluetoothDevices,
  type SavedBluetoothDevice,
} from '../../../services/bluetooth';

const DEVICE_STATUS_REFRESH_MS = 3000;

// Renders saved Bluetooth device details and lets the user remove the record.
export default function SavedDeviceDetailsPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [device, setDevice] = useState<SavedBluetoothDevice | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    let isRefreshing = false;
    let hasLoadedDevice = false;
    let hasAttemptedGattDiscovery = false;
    setLoadFailed(false);

    // Refreshes Android's pairing state and persists changes while this detail page is open.
    async function refreshDeviceStatus() {
      if (isRefreshing) return;
      isRefreshing = true;
      try {
        const devices = await getSavedBluetoothDevices();
        const savedDevice = devices.find((entry) => entry.identifier === id) || null;
        hasLoadedDevice = true;
        if (!savedDevice) {
          if (active) setDevice(null);
          return;
        }

        let refreshedDevice = savedDevice;
        let systemPairedDevices: SavedBluetoothDevice[] | null = null;
        let systemConnectedIds: Set<string> | null = null;
        let appConnectedDevice: Device | undefined;

        try {
          systemPairedDevices = await getSystemPairedBluetoothDevices();
        } catch (error) {
          console.warn('[Bluetooth] Could not refresh paired state on device details:', error);
        }
        try {
          systemConnectedIds = new Set((await getSystemConnectedBluetoothDevices()).map((entry) => normalizeBluetoothId(entry.id)));
        } catch (error) {
          console.warn('[Bluetooth] Could not refresh system connections on device details:', error);
        }
        try {
          const manager = getExistingBluetoothManager();
          const appConnectedDevices = manager ? await manager.connectedDevices([]) : [];
          appConnectedDevice = appConnectedDevices.find((entry) => (
            normalizeBluetoothId(entry.id) === normalizeBluetoothId(savedDevice.id)
          ));
        } catch (error) {
          console.warn('[Bluetooth] Could not refresh app BLE connections on device details:', error);
        }

        const matchingSystemPairedDevice = systemPairedDevices?.find((entry) => (
          normalizeBluetoothId(entry.id) === normalizeBluetoothId(savedDevice.id)
        ));
        const directPairingStatus = await getBluetoothPairingStatus(savedDevice.id);
        const pairingStatus: SavedBluetoothDevice['pairingStatus'] = matchingSystemPairedDevice || directPairingStatus === 'paired'
          ? 'paired'
          : systemPairedDevices || directPairingStatus === 'notPaired'
            ? 'notPaired'
            : savedDevice.pairingStatus;

        const normalizedDeviceId = normalizeBluetoothId(savedDevice.id);
        const systemPairedDevice = matchingSystemPairedDevice;
        const isConnected = Boolean(appConnectedDevice) || Boolean(systemConnectedIds?.has(normalizedDeviceId));
        let gattServiceUUIDs = savedDevice.gattServiceUUIDs;
        if (appConnectedDevice && !hasAttemptedGattDiscovery) {
          hasAttemptedGattDiscovery = true;
          try {
            await appConnectedDevice.discoverAllServicesAndCharacteristics();
            gattServiceUUIDs = (await appConnectedDevice.services()).map((service) => service.uuid);
          } catch (error) {
            console.warn('[Bluetooth] Could not refresh GATT services on device details:', error);
          }
        }

        refreshedDevice = {
          ...savedDevice,
          ...(systemPairedDevice ? {
            name: systemPairedDevice.name || savedDevice.name,
            technology: systemPairedDevice.technology,
            deviceType: systemPairedDevice.deviceType,
            deviceClass: systemPairedDevice.deviceClass,
            bluetoothAddress: systemPairedDevice.bluetoothAddress,
          } : {}),
          pairingStatus,
          connectionStatus: isConnected
            ? 'connected'
            : systemConnectedIds && savedDevice.technology !== 'classic' ? 'disconnected' : savedDevice.connectionStatus,
          supportedProfiles: appConnectedDevice ? ['GATT'] : savedDevice.supportedProfiles,
          gattServiceUUIDs,
        };

        if (JSON.stringify(refreshedDevice) !== JSON.stringify(savedDevice)) {
          await saveBluetoothDevices(devices.map((entry) => (
            entry.identifier === id ? refreshedDevice : entry
          )));
        }
        if (active) {
          setDevice((currentDevice) => (
            currentDevice?.identifier === id
              && JSON.stringify(currentDevice) === JSON.stringify(refreshedDevice)
              ? currentDevice
              : refreshedDevice
          ));
        }
      } catch {
        if (active && !hasLoadedDevice) setLoadFailed(true);
      } finally {
        isRefreshing = false;
      }
    }

    void refreshDeviceStatus();
    const refreshInterval = setInterval(() => {
      void refreshDeviceStatus();
    }, DEVICE_STATUS_REFRESH_MS);

    return () => {
      active = false;
      clearInterval(refreshInterval);
    };
  }, [id]));

  // Confirms deletion before removing the saved record and Android bond.
  function confirmDeleteDevice() {
    if (!device) return;
    Alert.alert(
      'Delete saved device?',
      `${device.name} will be removed from this app and unpaired from Android.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => void deleteDevice() },
      ],
    );
  }

  // Deletes the device record and removes its Android bond when paired.
  async function deleteDevice() {
    if (!device) return;
    setIsDeleting(true);
    try {
      const pairingStatus = await getBluetoothPairingStatus(device.id);
      const pairedDevices = await getSystemPairedBluetoothDevices().catch((): SavedBluetoothDevice[] => []);
      if (pairingStatus === 'paired' || pairedDevices.some((entry) => normalizeBluetoothId(entry.id) === normalizeBluetoothId(device.id))) {
        const started = await unpairBluetoothDevice(device.id);
        if (!started) throw new Error('Android could not start removing the Bluetooth bond.');
      }
      const manager = getExistingBluetoothManager();
      if (manager) await manager.cancelDeviceConnection(device.id).catch(() => undefined);
      await removeSavedBluetoothDevice(device.identifier);
      router.back();
    } catch {
      setLoadFailed(true);
      setIsDeleting(false);
    }
  }

  return (
    <SafeAreaView edges={[]} style={styles.screen}>
      <CollapsibleHeaderScrollView
        header={(
          <View style={styles.header}>
            <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} hitSlop={10}>
              <Text name="title2" style={styles.backIcon}>‹</Text>
            </Pressable>
            <Text name="title" style={styles.title}>Device details</Text>
          </View>
        )}
        contentContainerStyle={styles.content}
      >
      {loadFailed ? (
        <Text name="regular" style={styles.message}>Device information could not be loaded. Try again.</Text>
      ) : !device ? (
        <Text name="regular" style={styles.message}>This saved device could not be found.</Text>
      ) : (
        <>
          <View style={styles.deviceIcon}>
            <Text name="regular" style={styles.deviceGlyph}>{deviceTypeIcon(device.technology)}</Text>
          </View>
          <Text name="pageTitle" style={styles.deviceName}>{device.name}</Text>
          <Text name="regular" style={styles.deviceType}>{deviceTypeLabel(device.technology)}</Text>

          <View style={styles.detailsCard}>
            <DeviceDetail label="Connection" value={device.connectionStatus} />
            <DeviceDetail label="Pairing" value={device.pairingStatus} />
            <DeviceDetail label="Profiles" value={formatList(deviceProfileLabels(device))} />
            <DeviceDetail label="GATT services" value={formatList(device.gattServiceUUIDs)} />
            <DeviceDetail label="Bluetooth address" value={device.bluetoothAddress || 'Not available'} />
            <DeviceDetail label="App device ID" value={device.identifier} />
          </View>

          <Pressable
            accessibilityRole="button"
            disabled={isDeleting}
            onPress={confirmDeleteDevice}
            style={[styles.deleteButton, isDeleting && styles.buttonDisabled]}
          >
            <Text name="title3" style={styles.deleteButtonText}>{isDeleting ? 'Deleting…' : 'Delete saved device'}</Text>
          </Pressable>
        </>
      )}
      </CollapsibleHeaderScrollView>
    </SafeAreaView>
  );
}

// Renders one saved-device attribute.
function DeviceDetail({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <Text name="regular" style={styles.detailLabel}>{label}</Text>
      <Text name="regular" style={styles.detailValue}>{value}</Text>
    </View>
  );
}

// Formats a device metadata list or marks unavailable values.
function formatList(values: string[]) {
  return values.length ? values.join(', ') : 'Not available';
}

// Normalizes Android Bluetooth addresses before matching native query results.
function normalizeBluetoothId(deviceId: string) {
  return deviceId.trim().toLowerCase();
}

// Adds the HID over GATT profile when Android reports its standard HID service.
function deviceProfileLabels(device: SavedBluetoothDevice) {
  const hasHidService = device.gattServiceUUIDs.some((uuid) => {
    const normalizedUuid = uuid.toLowerCase().replace(/-/g, '');
    return normalizedUuid === '1812' || normalizedUuid.startsWith('00001812');
  });
  return hasHidService
    ? Array.from(new Set([...device.supportedProfiles, 'HID over GATT (HOGP)']))
    : device.supportedProfiles;
}

// Maps known Bluetooth technology to a compact icon.
function deviceTypeIcon(technology: SavedBluetoothDevice['technology']) {
  if (technology === 'ble') return '⌁';
  if (technology === 'classic' || technology === 'dual') return 'ᛒ';
  return '⌁';
}

// Formats the saved technology for the device header.
function deviceTypeLabel(technology: SavedBluetoothDevice['technology']) {
  if (technology === 'ble') return 'Bluetooth Low Energy';
  if (technology === 'classic') return 'Classic Bluetooth';
  if (technology === 'dual') return 'Dual-mode Bluetooth';
  return 'Bluetooth device';
}

// Styles the detail page and destructive action.
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  header: { height: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 24 },
  backIcon: { color: '#173d35', fontSize: 32, lineHeight: 38 },
  title: { color: '#173d35' },
  content: { paddingHorizontal: 24, paddingTop: 28, paddingBottom: 36, alignItems: 'flex-start' },
  deviceIcon: { width: 58, height: 58, alignItems: 'center', justifyContent: 'center', borderRadius: 19, backgroundColor: '#eaf2e3' },
  deviceGlyph: { color: '#173d35', fontSize: 30 },
  deviceName: { color: '#173d35', marginTop: 18 },
  deviceType: { color: '#70817c', marginTop: 5 },
  detailsCard: { alignSelf: 'stretch', paddingHorizontal: 16, marginTop: 26, borderRadius: 16, backgroundColor: '#f7f9f7' },
  detailRow: { paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#dce5de' },
  detailLabel: { color: '#70817c', fontSize: 12 },
  detailValue: { color: '#173d35', marginTop: 4, lineHeight: 20 },
  deleteButton: { alignSelf: 'stretch', minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 22, borderRadius: 14, backgroundColor: '#a93434' },
  deleteButtonText: { color: '#fff' },
  buttonDisabled: { opacity: 0.55 },
  message: { color: '#70817c', padding: 24 },
});
