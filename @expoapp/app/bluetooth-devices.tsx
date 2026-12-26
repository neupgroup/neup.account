import { CollapsibleHeaderScrollView } from '../components/layout/collapsible-header-scroll-view';
import Constants, { AppOwnership } from 'expo-constants';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  PermissionsAndroid,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import type { Device } from 'react-native-ble-plx';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BottomSheet } from '../components/ui/bottom-sheet';
import { Text } from '@neup/components/ui/text';
import logger from '@neup/logica/logger';
import {
  getBluetoothManager,
  getExistingBluetoothManager,
  createBleDeviceRecord,
  getBluetoothPairingStatus,
  getBluetoothPairingStatusForPairing,
  openSystemBluetoothSettings,
  pairBluetoothDevice,
  startClassicBluetoothDiscovery,
  stopClassicBluetoothDiscovery,
  getDiscoveredClassicBluetoothDevices,
  subscribeToClassicBluetoothDevices,
  unpairBluetoothDevice,
  getSystemConnectedBluetoothDevices,
  getSystemPairedBluetoothDevices,
  getSavedBluetoothDevices,
  logSavedBluetoothDevices,
  saveBluetoothDevices,
  type SavedBluetoothDevice,
  type SystemConnectedBluetoothDevice,
} from '../services/bluetooth';

const SCAN_DURATION_MS = 10000;
const SHOW_UNNAMED_DEVICES_KEY = '@neupapp/show-unnamed-bluetooth-devices';

// Converts native bridge errors into readable diagnostics, preserving Android codes and stacks.
function describeBluetoothError(error: unknown) {
  if (typeof error === 'object' && error !== null) {
    const nativeError = error as Record<string, unknown>;
    return {
      name: nativeError.name ?? (error instanceof Error ? error.name : null),
      message: nativeError.message ?? String(error),
      code: nativeError.code ?? null,
      nativeErrorCode: nativeError.nativeErrorCode ?? null,
      nativeStackAndroid: nativeError.nativeStackAndroid ?? null,
      userInfo: nativeError.userInfo ?? null,
      stack: nativeError.stack ?? null,
      cause: nativeError.cause ?? null,
    };
  }
  return { message: String(error) };
}

// Sends pairing diagnostics through Logica and records a console fallback if Logica rejects them.
async function logBluetoothPairingEvent(data: Record<string, unknown>) {
  try {
    const response = await logger().type('bluetooth_pairing').log(data);
    if (!response.ok) {
      console.log('[Bluetooth] Logica pairing log was rejected:', JSON.stringify(response.body));
    }
  } catch (error) {
    console.log('[Bluetooth] Logica pairing log failed:', JSON.stringify(describeBluetoothError(error)));
  }
}

// Renders the My Devices page and Android Bluetooth device management.
export default function MyDevicesPage() {
  const router = useRouter();
  const [permissionStatus, setPermissionStatus] = useState<PermissionStatus>('checking');
  const [savedDevices, setSavedDevices] = useState<SavedBluetoothDevice[]>([]);
  const [systemConnectedDevices, setSystemConnectedDevices] = useState<SystemConnectedBluetoothDevice[]>([]);
  const [systemPairedDevices, setSystemPairedDevices] = useState<SavedBluetoothDevice[]>([]);
  const [activeBleDevices, setActiveBleDevices] = useState<Device[]>([]);
  const [discoveredDevices, setDiscoveredDevices] = useState<Device[]>([]);
  const [isScanning, setIsScanning] = useState(false);
  const [busyDeviceId, setBusyDeviceId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [pairingErrorDeviceName, setPairingErrorDeviceName] = useState<string | null>(null);
  const [showUnnamedDevices, setShowUnnamedDevices] = useState(false);
  const scanTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasScannedOnFocus = useRef(false);

  useEffect(() => {
    void AsyncStorage.getItem(SHOW_UNNAMED_DEVICES_KEY)
      .then((value) => setShowUnnamedDevices(value === 'true'))
      .catch((error) => console.warn('[Bluetooth] Could not load unnamed-device preference:', error));

    if (Platform.OS !== 'android') {
      setPermissionStatus('unsupported');
    } else if (Constants.appOwnership === AppOwnership.Expo) {
      setPermissionStatus('developmentBuildRequired');
    } else {
      void requestBluetoothAccess();
    }

    return () => {
      if (scanTimer.current) clearTimeout(scanTimer.current);
      getExistingBluetoothManager()?.stopDeviceScan();
      void stopClassicBluetoothDiscovery();
    };
  }, []);

  // Persists whether unnamed Bluetooth devices should appear in device lists.
  async function toggleUnnamedDevices() {
    const nextValue = !showUnnamedDevices;
    setShowUnnamedDevices(nextValue);
    try {
      await AsyncStorage.setItem(SHOW_UNNAMED_DEVICES_KEY, String(nextValue));
    } catch (error) {
      console.warn('[Bluetooth] Could not save unnamed-device preference:', error);
    }
  }

  // Requests the runtime Bluetooth permissions required by this Android version.
  async function requestBluetoothAccess() {
    setPermissionStatus('checking');
    try {
      const apiLevel = Number(Platform.Version);
      const permissions = apiLevel >= 31
        ? [
            PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
            PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
            PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
          ]
        : [PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION];
      const results = await PermissionsAndroid.requestMultiple(permissions);
      const granted = permissions.every(
        (permission) => results[permission] === PermissionsAndroid.RESULTS.GRANTED,
      );
      setPermissionStatus(granted ? 'granted' : 'denied');
      setMessage(granted ? '' : 'Bluetooth permission is needed to find nearby devices.');
      if (granted) void loadSavedDevices();
    } catch {
      setPermissionStatus('denied');
      setMessage('Could not request Bluetooth permission. Please try again.');
    }
  }

  // Reads locally saved Bluetooth device names and IDs.
  const loadSavedDevices = useCallback(async () => {
    try {
      const persistedDevices = await getSavedBluetoothDevices();
      let devices = persistedDevices;
      console.info('[Bluetooth] My Devices list loaded:', devices);
      let systemDevices: SystemConnectedBluetoothDevice[] = [];
      try {
        systemDevices = await getSystemConnectedBluetoothDevices();
        setSystemConnectedDevices(systemDevices);
        console.info('[Bluetooth] System connected devices:', systemDevices);
      } catch (error) {
        setSystemConnectedDevices([]);
        console.warn('[Bluetooth] Could not query system connected devices:', error);
      }
      let pairedDevices: SavedBluetoothDevice[] | null = null;
      try {
        pairedDevices = await getSystemPairedBluetoothDevices();
        setSystemPairedDevices(pairedDevices);
        console.info('[Bluetooth] System paired devices:', pairedDevices);
      } catch (error) {
        setSystemPairedDevices([]);
        console.warn('[Bluetooth] Could not query system paired devices:', error);
      }
      if (pairedDevices) {
        const pairedIds = new Set(pairedDevices.map((device) => device.id));
        const reconciledDevices = devices.map((device) => ({
          ...device,
          pairingStatus: pairedIds.has(device.id)
            ? 'paired' as const
            : device.pairingStatus === 'paired' ? 'notPaired' as const : device.pairingStatus,
        }));
        if (reconciledDevices.some((device, index) => device.pairingStatus !== devices[index]?.pairingStatus)) {
          await saveBluetoothDevices(reconciledDevices);
        }
        devices = reconciledDevices;
      }
      setSavedDevices(devices);
      const manager = getExistingBluetoothManager();
      const connectedDevices = manager ? await manager.connectedDevices([]) : [];
      setActiveBleDevices(connectedDevices);
      console.info('[Bluetooth] App BLE manager connections:', connectedDevices.map((device) => ({
        id: device.id,
        name: device.name || device.localName || 'Unnamed Bluetooth device',
      })));
    } catch {
      setMessage('Saved devices could not be loaded.');
      await logSavedBluetoothDevices('My Devices load failed');
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void loadSavedDevices();
    void logSavedBluetoothDevices('My Devices page focused');
    if (permissionStatus === 'granted' && !hasScannedOnFocus.current) {
      hasScannedOnFocus.current = true;
      void scanForDevices();
    }

    return () => {
      if (scanTimer.current) clearTimeout(scanTimer.current);
      getExistingBluetoothManager()?.stopDeviceScan();
      void stopClassicBluetoothDiscovery();
      setIsScanning(false);
      hasScannedOnFocus.current = false;
    };
  }, [permissionStatus, loadSavedDevices]));

  // Opens saved device details using its app-owned identifier.
  function openSavedDevice(deviceId: string) {
    const device = savedDevices.find((saved) => saved.id === deviceId);
    if (device) router.push(`/profile/devices/${device.identifier}`);
  }

  // Scans nearby BLE devices for a short window and deduplicates scan results.
  async function scanForDevices() {
    if (isScanning) return;
    if (permissionStatus !== 'granted') return;

    setMessage('');
    getExistingBluetoothManager()?.stopDeviceScan();
    if (scanTimer.current) clearTimeout(scanTimer.current);
    setDiscoveredDevices([]);
    setIsScanning(true);
    try {
      const manager = getBluetoothManager();
      const adapterState = await manager.state();
      if (adapterState !== 'PoweredOn') {
        setMessage('Turn on Bluetooth on your device, then scan again.');
        setIsScanning(false);
        return;
      }

      const unsubscribeClassic = subscribeToClassicBluetoothDevices((nativeDevice) => {
        const classicDevice = {
          id: nativeDevice.id,
          name: nativeDevice.name,
          localName: nativeDevice.name,
          rssi: null,
          manufacturerData: null,
          serviceData: null,
          serviceUUIDs: [],
          solicitedServiceUUIDs: null,
          mtu: 23,
          txPowerLevel: null,
          isConnectable: null,
          overflowServiceUUIDs: null,
        } as unknown as Device;
        setDiscoveredDevices((devices) => [
          ...devices.filter((device) => device.id !== classicDevice.id),
          classicDevice,
        ]);
      });
      try {
        await startClassicBluetoothDiscovery();
        const initialClassicDevices = await getDiscoveredClassicBluetoothDevices();
        setDiscoveredDevices((devices) => {
          const next = new Map(devices.map((device) => [device.id, device]));
          initialClassicDevices.forEach((nativeDevice) => next.set(nativeDevice.id, {
            id: nativeDevice.id,
            name: nativeDevice.name,
            localName: nativeDevice.name,
          } as Device));
          return Array.from(next.values());
        });
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'Classic Bluetooth discovery could not start.');
      }

      await manager.startDeviceScan(null, { allowDuplicates: false }, (error, device) => {
        if (error) {
          unsubscribeClassic();
          void stopClassicBluetoothDiscovery();
          setMessage(error.message || 'Bluetooth scanning stopped unexpectedly.');
          manager.stopDeviceScan();
          setIsScanning(false);
          return;
        }
        if (!device) return;
        setDiscoveredDevices((currentDevices) => {
          if (currentDevices.some((currentDevice) => currentDevice.id === device.id)) {
            return currentDevices;
          }
          return [...currentDevices, device];
        });
      });
      scanTimer.current = setTimeout(() => {
        manager.stopDeviceScan();
        unsubscribeClassic();
        void stopClassicBluetoothDiscovery();
        setIsScanning(false);
      }, SCAN_DURATION_MS);
    } catch {
      setIsScanning(false);
      setMessage('Bluetooth scanning needs an installed development build.');
    }
  }

  // Connects to a previously added device again.
  async function reconnectDevice(savedDevice: SavedBluetoothDevice) {
    if (savedDevice.technology === 'classic') {
      setMessage(`${savedDevice.name} must be connected through Android Bluetooth settings.`);
      return;
    }
    setBusyDeviceId(savedDevice.id);
    setMessage('');
    try {
      const device = await getBluetoothManager().connectToDevice(savedDevice.id, {
        timeout: 15000,
      });
      await device.discoverAllServicesAndCharacteristics();
      const pairingStatus = await getBluetoothPairingStatus(device.id);
      setActiveBleDevices((currentDevices) => [
        ...currentDevices.filter((currentDevice) => currentDevice.id !== savedDevice.id),
        device,
      ]);
      const refreshedRecord = createBleDeviceRecord(device, {
        gattServiceUUIDs: (await device.services()).map((service) => service.uuid),
        connectionStatus: 'connected',
        lastUsedAt: new Date().toISOString(),
        connectionSource: 'app',
      });
      refreshedRecord.pairingStatus = pairingStatus;
      const latestSavedDevices = await getSavedBluetoothDevices();
      const updatedDevices = mergeDevices(latestSavedDevices, [
        { ...savedDevice, ...refreshedRecord, identifier: savedDevice.identifier },
      ]);
      await saveBluetoothDevices(updatedDevices);
      setSavedDevices(updatedDevices);
      await logSavedBluetoothDevices(`device connected: ${savedDevice.name}`);
      setMessage(`${savedDevice.name} connected.`);
    } catch {
      setMessage(`Could not connect to ${savedDevice.name}. Try scanning again.`);
    } finally {
      setBusyDeviceId(null);
    }
  }

  // Disconnects the device and removes its Android system bond.
  async function unpairDevice(deviceId: string) {
    setBusyDeviceId(deviceId);
    try {
      const pairingStatus = await getBluetoothPairingStatus(deviceId);
      const isPaired = pairingStatus === 'paired'
        || systemPairedDevices.some((device) => device.id === deviceId);
      if (activeBleDevices.some((device) => device.id === deviceId)) {
        await getBluetoothManager().cancelDeviceConnection(deviceId);
        setActiveBleDevices((devices) => devices.filter((device) => device.id !== deviceId));
      }
      if (isPaired) {
        const started = await unpairBluetoothDevice(deviceId);
        if (!started) throw new Error('Android could not start removing the Bluetooth bond.');
      }
      const latestDevices = await getSavedBluetoothDevices();
      const updatedDevices = latestDevices.filter((device) => device.id !== deviceId);
      await saveBluetoothDevices(updatedDevices);
      setSavedDevices(updatedDevices);
      setSystemPairedDevices((devices) => devices.filter((device) => device.id !== deviceId));
      if (isPaired) {
        setMessage('Device unpaired and removed.');
      } else {
        setMessage('Device removed.');
      }
    } catch {
      setMessage('Could not unpair this device. Try Android Bluetooth settings.');
    } finally {
      setBusyDeviceId(null);
    }
  }

  // Starts Android bonding and saves the resulting bond state for this device.
  async function pairDevice(deviceId: string, nearbyDevice?: Device) {
    setBusyDeviceId(deviceId);
    setMessage('Confirm pairing in the Android Bluetooth prompt.');
    const deviceName = nearbyDevice?.name || nearbyDevice?.localName || deviceId;
    console.info('[Bluetooth] Pairing started:', { deviceId, deviceName, platform: Platform.OS });
    void logBluetoothPairingEvent({
      event: 'pairing_started',
      device: { id: deviceId, name: deviceName },
      context: { platform: Platform.OS, screen: '/my-devices' },
      timestamp: new Date().toISOString(),
    });
    try {
      const started = await pairBluetoothDevice(deviceId);
      if (!started) {
        const reason = 'Android BluetoothDevice.createBond() returned false.';
        const details = { event: 'pairing_not_started', deviceId, deviceName, reason };
        console.log('[Bluetooth] Pairing was not started:', JSON.stringify(details));
        void logBluetoothPairingEvent({ ...details, timestamp: new Date().toISOString() });
        setPairingErrorDeviceName(deviceName);
        return;
      }

      let pairingStatus = await getBluetoothPairingStatusForPairing(deviceId);
      for (let attempt = 0; pairingStatus !== 'paired' && attempt < 20; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        pairingStatus = await getBluetoothPairingStatusForPairing(deviceId);
      }
      if (pairingStatus !== 'paired') {
        const reason = `Pairing timed out after 20 seconds; Android bond state is "${pairingStatus}".`;
        const details = { event: 'pairing_incomplete', deviceId, deviceName, pairingStatus, reason };
        console.log('[Bluetooth] Pairing was not completed:', JSON.stringify(details));
        void logBluetoothPairingEvent({ ...details, timestamp: new Date().toISOString() });
        setPairingErrorDeviceName(deviceName);
        return;
      }

      const latestDevices = await getSavedBluetoothDevices();
      const existingDevice = latestDevices.find((device) => device.id === deviceId);
      const pairedRecord = existingDevice
        ? { ...existingDevice, pairingStatus: 'paired' as const, pairedThroughApp: true }
        : nearbyDevice
          ? {
              ...createBleDeviceRecord(nearbyDevice),
              pairingStatus: 'paired' as const,
              pairedThroughApp: true,
            }
          : undefined;
      const updatedDevices = pairedRecord
        ? mergeDevices(latestDevices, [pairedRecord])
        : latestDevices;
      await saveBluetoothDevices(updatedDevices);
      setSavedDevices(updatedDevices);
      setSystemPairedDevices(await getSystemPairedBluetoothDevices());
      console.info('[Bluetooth] Pairing succeeded:', { deviceId, deviceName });
      void logBluetoothPairingEvent({
        event: 'pairing_succeeded',
        device: { id: deviceId, name: deviceName },
        timestamp: new Date().toISOString(),
      });
      setMessage('Device paired.');
    } catch (error) {
      const errorDetails = describeBluetoothError(error);
      const details = {
        event: 'pairing_failed',
        device: { id: deviceId, name: deviceName },
        error: errorDetails,
        context: { platform: Platform.OS, screen: '/my-devices' },
        timestamp: new Date().toISOString(),
      };
      console.log('[Bluetooth] Pairing failed with native error:', JSON.stringify(details));
      void logBluetoothPairingEvent(details);
      setPairingErrorDeviceName(deviceName);
    } finally {
      setBusyDeviceId(null);
    }
  }

  const systemConnectedIds = new Set(systemConnectedDevices.map((device) => device.id));
  const appConnectedIds = new Set(activeBleDevices.map((device) => device.id));
  const systemPairedIds = new Set(systemPairedDevices.map((device) => device.id));
  const connectedDeviceRows = activeBleDevices.map((device) => ({
      id: device.id,
      name: deviceLabel(device),
      deviceType: deviceTypeForBle(device),
      source: 'ble' as const,
    }));
  const visibleConnectedDeviceRows = connectedDeviceRows.filter((device) =>
    showUnnamedDevices || !isUnnamedDeviceName(device.name) || device.deviceType !== 'unknown');
  const savedDevicesById = new Map(savedDevices.map((device) => [device.id, device]));
  const pairedDevicesById = new Map<string, SavedBluetoothDevice>();
  systemPairedDevices.forEach((device) => {
    const savedDevice = savedDevicesById.get(device.id);
    pairedDevicesById.set(device.id, savedDevice ? { ...device, ...savedDevice, pairingStatus: 'paired' } : device);
  });
  savedDevices.filter((device) => device.pairingStatus === 'paired').forEach((device) => {
    pairedDevicesById.set(device.id, device);
  });
  const visiblePairedDevices = Array.from(pairedDevicesById.values())
    .filter((device) => showUnnamedDevices
      || !isUnnamedDeviceName(savedDeviceLabel(device))
      || device.deviceType !== 'unknown')
    .sort(compareSavedDeviceUsage);
  const visibleSavedDevices = savedDevices
    .filter((device) => !systemPairedIds.has(device.id)
      && device.pairingStatus !== 'paired'
      && (showUnnamedDevices || !isUnnamedDeviceName(savedDeviceLabel(device)) || device.deviceType !== 'unknown'))
    .sort(compareSavedDeviceUsage);
  const visibleScannedDevices = discoveredDevices.filter((device) =>
    !systemConnectedIds.has(device.id)
    && !systemPairedIds.has(device.id)
    && !appConnectedIds.has(device.id)
    && !savedDevicesById.has(device.id)
    && (showUnnamedDevices || !isUnnamedDeviceName(deviceLabel(device)) || deviceTypeForBle(device) !== 'unknown'));

  return (
    <SafeAreaView edges={[]} style={styles.screen}>
      <CollapsibleHeaderScrollView
        header={(
          <View style={styles.header}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go back"
              onPress={() => router.back()}
              hitSlop={10}
            >
              <Text name="title2" style={styles.backIcon}>‹</Text>
            </Pressable>
            <Text name="title" style={styles.title}>Bluetooth devices</Text>
          </View>
        )}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {permissionStatus === 'unsupported' ? (
          <View style={styles.noticeCard}>
            <Text name="title3" style={styles.noticeTitle}>Android only</Text>
            <Text name="regular" style={styles.noticeText}>
              Bluetooth device setup is currently available on Android.
            </Text>
          </View>
        ) : permissionStatus === 'developmentBuildRequired' ? (
          <View style={styles.noticeCard}>
            <Text name="title3" style={styles.noticeTitle}>Install the development build</Text>
            <Text name="regular" style={styles.noticeText}>
              Bluetooth needs a native Android build. Expo Go does not include the Bluetooth module.
            </Text>
          </View>
        ) : permissionStatus === 'checking' ? (
          <Text name="regular" style={styles.helperText}>Requesting Bluetooth access…</Text>
        ) : permissionStatus === 'denied' ? (
          <Pressable style={styles.primaryButton} onPress={() => void requestBluetoothAccess()}>
            <Text name="title3" style={styles.primaryButtonText}>Allow Bluetooth access</Text>
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            onPress={() => void scanForDevices()}
            disabled={isScanning}
            style={styles.primaryButton}
          >
            <Text name="title3" style={styles.primaryButtonText}>
              {isScanning ? 'Scanning nearby devices…' : 'Refresh nearby devices'}
            </Text>
          </Pressable>
        )}

        {message ? <Text name="regular" style={styles.message}>{message}</Text> : null}

        {visibleConnectedDeviceRows.map((device) => {
          const saved = savedDevices.find((entry) => entry.id === device.id);
          const systemDevice = systemConnectedDevices.find((entry) => entry.id === device.id);
          const pairingStatus = systemDevice?.pairingStatus ?? saved?.pairingStatus ?? 'unknown';
          return (
            <DeviceRow
              key={`connected-${device.id}`}
              name={device.name}
              deviceType={device.deviceType}
              detail={`Connected · ${pairingStatusLabel(pairingStatus)}`}
              actionLabel="Unpair"
              disabled={busyDeviceId === device.id}
              onNamePress={saved ? () => openSavedDevice(device.id) : undefined}
              onPress={() => void unpairDevice(device.id)}
            />
          );
        })}

        {visiblePairedDevices.map((device) => (
          <DeviceRow
            key={`paired-${device.id}`}
            name={savedDeviceLabel(device)}
            deviceType={device.deviceType}
            detail="Paired"
            actionLabel={systemConnectedIds.has(device.id) || appConnectedIds.has(device.id) ? 'Unpair' : 'Connect'}
            disabled={busyDeviceId === device.id}
            onNamePress={savedDevices.some((saved) => saved.id === device.id)
              ? () => openSavedDevice(device.id)
              : undefined}
            onPress={() => systemConnectedIds.has(device.id) || appConnectedIds.has(device.id)
              ? void unpairDevice(device.id)
              : device.technology === 'classic'
              ? void openSystemBluetoothSettings()
              : void reconnectDevice(device)}
          />
        ))}

        {visibleSavedDevices.map((device) => {
          return (
            <DeviceRow
              key={`saved-${device.id}`}
              name={savedDeviceLabel(device)}
              deviceType={device.deviceType}
              detail="Saved · Not paired"
              actionLabel="Pair"
              disabled={busyDeviceId === device.id}
              onNamePress={() => openSavedDevice(device.id)}
              onPress={() => void pairDevice(device.id)}
            />
          );
        })}

        {permissionStatus === 'granted' && visibleScannedDevices.length === 0 ? (
          <Text name="regular" style={styles.helperText}>
            {showUnnamedDevices ? 'No nearby Bluetooth devices found yet.' : 'No nearby named devices found yet.'}
          </Text>
        ) : null}
        {permissionStatus === 'granted' ? visibleScannedDevices.map((device) => {
          return (
            <DeviceRow
              key={`scanned-${device.id}`}
              name={deviceLabel(device)}
              deviceType={deviceTypeForBle(device)}
              detail="Nearby Bluetooth device"
              actionLabel="Pair"
              disabled={busyDeviceId === device.id}
              onPress={() => void pairDevice(device.id, device)}
            />
          );
        }) : null}

        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: showUnnamedDevices }}
          onPress={() => void toggleUnnamedDevices()}
          style={styles.unnamedToggle}
        >
          <Text name="title3" style={styles.unnamedCheckbox}>{showUnnamedDevices ? '☑' : '☐'}</Text>
          <Text name="regular" style={styles.unnamedToggleText}>Show UnNamed devices</Text>
        </Pressable>
      </CollapsibleHeaderScrollView>

      <BottomSheet
        visible={pairingErrorDeviceName !== null}
        onClose={() => setPairingErrorDeviceName(null)}
        contentStyle={styles.pairingErrorSheet}
      >
        <View style={styles.pairingErrorContent}>
          <Text name="title2" style={styles.pairingErrorTitle}>The device could not be paired</Text>
          {pairingErrorDeviceName ? (
            <Text name="regular" style={styles.pairingErrorText}>{pairingErrorDeviceName}</Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            onPress={() => setPairingErrorDeviceName(null)}
            style={styles.primaryButton}
          >
            <Text name="title3" style={styles.primaryButtonText}>Got it</Text>
          </Pressable>
        </View>
      </BottomSheet>
    </SafeAreaView>
  );
}

type PermissionStatus = 'checking' | 'granted' | 'denied' | 'unsupported' | 'developmentBuildRequired';

// Creates a readable name for scan results that do not broadcast a local name.
function deviceLabel(device: Device) {
  return device.name?.trim() || device.localName?.trim() || 'Unnamed Bluetooth device';
}

// Replaces old saved fallback labels that exposed part of the Bluetooth identifier.
function savedDeviceLabel(device: SavedBluetoothDevice) {
  if (/^Bluetooth device\s+[a-f0-9]{4}$/i.test(device.name.trim())) {
    return 'Unnamed Bluetooth device';
  }
  return device.name.trim() || 'Unnamed Bluetooth device';
}

// Treat missing names and legacy generated labels as unnamed.
function isUnnamedDeviceName(name: string) {
  return !name.trim()
    || name.trim().toLowerCase() === 'unnamed bluetooth device'
    || /^Bluetooth device\s+[a-f0-9]{4}$/i.test(name.trim());
}

// Uses advertised GATT services to recognize common BLE accessory categories.
function deviceTypeForBle(device: Device) {
  const services = (device.serviceUUIDs ?? []).map((uuid) => uuid.toLowerCase());
  if (services.some((uuid) => uuid.includes('1812'))) return 'controller';
  if (services.some((uuid) => uuid.includes('180a'))) return 'peripheral';
  return 'unknown';
}

// Returns type metadata when the Bluetooth system query supplies it.
function deviceTypeForSaved(device: { deviceType?: string }) {
  return device.deviceType || 'unknown';
}

// Formats the saved Android bond state without equating connection with pairing.
function pairingStatusLabel(status?: string) {
  if (status === 'paired') return 'Paired';
  if (status === 'notPaired') return 'Not paired';
  return 'Pairing status unknown';
}

// Combines debug entries with persisted entries while keeping one row per device ID.
function mergeDevices(...deviceGroups: SavedBluetoothDevice[][]) {
  const devicesById = new Map<string, SavedBluetoothDevice>();
  deviceGroups.flat().forEach((device) => {
    const previous = devicesById.get(device.id);
    devicesById.set(device.id, previous
      ? { ...previous, ...device, identifier: previous.identifier }
      : device);
  });
  return Array.from(devicesById.values());
}

// Sorts saved devices by most recent use, then alphabetically when timestamps are absent or equal.
function compareSavedDeviceUsage(first: SavedBluetoothDevice, second: SavedBluetoothDevice) {
  const firstUsage = first.lastUsedAt ? Date.parse(first.lastUsedAt) : Number.NaN;
  const secondUsage = second.lastUsedAt ? Date.parse(second.lastUsedAt) : Number.NaN;
  const firstHasUsage = Number.isFinite(firstUsage);
  const secondHasUsage = Number.isFinite(secondUsage);
  if (firstHasUsage && secondHasUsage && firstUsage !== secondUsage) return secondUsage - firstUsage;
  if (firstHasUsage !== secondHasUsage) return firstHasUsage ? -1 : 1;
  return savedDeviceLabel(first).localeCompare(savedDeviceLabel(second));
}

// Renders one nearby or saved device with its current connection action.
function DeviceRow({
  name,
  deviceType = 'unknown',
  detail,
  actionLabel,
  disabled,
  actions,
  onNamePress,
  onPress,
}: {
  name: string;
  deviceType?: string;
  detail: string;
  actionLabel: string;
  disabled: boolean;
  actions?: { label: string; onPress: () => void }[];
  onNamePress?: () => void;
  onPress: () => void;
}) {
  return (
    <View style={styles.deviceRow}>
      <View style={styles.deviceIcon}>
        <Text name="regular" style={styles.deviceGlyph}>{deviceTypeIcon(deviceType)}</Text>
      </View>
      <Pressable disabled={!onNamePress} onPress={onNamePress} style={styles.deviceCopy}>
        <Text name="title3" style={styles.deviceName} numberOfLines={1}>{name}</Text>
        <Text name="regular" style={styles.deviceDetail}>{detail}</Text>
      </Pressable>
      {actions ? (
        <View style={styles.deviceActions}>
          {actions.map((action) => (
            <Pressable
              key={action.label}
              accessibilityRole="button"
              disabled={disabled}
              onPress={action.onPress}
              style={[styles.deviceAction, disabled && styles.deviceActionDisabled]}
            >
              <Text name="regular" style={styles.deviceActionText}>{action.label}</Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          disabled={disabled}
          onPress={onPress}
          style={[styles.deviceAction, disabled && styles.deviceActionDisabled]}
        >
          <Text name="regular" style={styles.deviceActionText}>{actionLabel}</Text>
        </Pressable>
      )}
    </View>
  );
}

// Chooses a recognizable symbol for a known Bluetooth accessory category.
function deviceTypeIcon(deviceType: string) {
  switch (deviceType) {
    case 'mouse': return '🖱';
    case 'keyboard': return '⌨';
    case 'controller': return '🎮';
    case 'earphones': return '🎧';
    case 'speaker': return '🔊';
    case 'phone': return '📱';
    case 'computer': return '💻';
    case 'car-audio': return '🚘';
    default: return '⌁';
  }
}

// Styles the permission, scanner, and connected device states.
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  header: { height: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 24 },
  backIcon: { color: '#173d35', fontSize: 32, lineHeight: 38 },
  title: { color: '#173d35' },
  content: { paddingHorizontal: 24, paddingTop: 18, paddingBottom: 32 },
  noticeCard: { padding: 18, borderRadius: 18, backgroundColor: '#f3f6f3' },
  noticeTitle: { color: '#173d35' },
  noticeText: { color: '#70817c', marginTop: 6 },
  helperText: { color: '#70817c', paddingVertical: 16 },
  primaryButton: {
    minHeight: 48,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: '#173d35',
  },
  primaryButtonText: { color: '#d8f36a' },
  message: { color: '#52635d', marginTop: 14, lineHeight: 20 },
  pairingErrorSheet: { paddingHorizontal: 24 },
  pairingErrorContent: { gap: 14, paddingBottom: 8 },
  pairingErrorTitle: { color: '#173d35' },
  pairingErrorText: { color: '#70817c' },
  unnamedToggle: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 28,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: '#f3f6f3',
  },
  unnamedCheckbox: { color: '#173d35', fontSize: 22 },
  unnamedToggleText: { color: '#173d35' },
  deviceRow: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 16,
    backgroundColor: '#f7f9f7',
    marginTop: 10,
  },
  deviceIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#eaf2e3',
  },
  deviceGlyph: { color: '#173d35', fontSize: 24 },
  deviceCopy: { flex: 1, minWidth: 0, marginLeft: 12 },
  deviceActions: { alignItems: 'flex-end', gap: 5, marginLeft: 8 },
  deviceName: { color: '#173d35' },
  deviceDetail: { color: '#70817c', fontSize: 12, lineHeight: 17, marginTop: 2 },
  deviceAction: {
    minHeight: 34,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 17,
    backgroundColor: '#eaf2e3',
    marginLeft: 8,
  },
  deviceActionDisabled: { opacity: 0.5 },
  deviceActionText: { color: '#173d35', fontSize: 12 },
});
