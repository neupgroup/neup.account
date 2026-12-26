import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, View } from 'react-native';
import { CollapsibleHeaderScrollView } from '../../components/layout/collapsible-header-scroll-view';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '@neup/components/ui/text';
import {
  connectionErrorMessage,
  deleteSavedWifi,
  getWifiPassword,
  loadSavedWifis,
  openSavedWifiSettings,
  requestWifiConnection,
  requestWifiPermission,
  scanNearbyWifis,
  type NearbyWifi,
  type SavedWifi,
} from '../../services/wifi';

// Renders a flat list of Wi-Fi entries managed by NeupApp.
export default function ConnectivityPage() {
  const router = useRouter();
  const [savedWifis, setSavedWifis] = useState<SavedWifi[]>([]);
  const [nearbyWifis, setNearbyWifis] = useState<NearbyWifi[]>([]);
  const [isScanning, setIsScanning] = useState(false);
  const [busyWifiId, setBusyWifiId] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  useFocusEffect(useCallback(() => {
    void loadSavedWifis().then(setSavedWifis).catch(() => {
      setMessage('Saved Wi-Fi entries could not be loaded.');
    });
  }, []));

  // Scans nearby access points only after the user explicitly taps Scan.
  const scanWifis = useCallback(async () => {
    setIsScanning(true);
    setMessage('');
    try {
      const networks = await scanNearbyWifis();
      setNearbyWifis(networks.filter((wifi) => wifi.SSID));
    } catch (error) {
      setMessage(connectionErrorMessage(error));
    } finally {
      setIsScanning(false);
    }
  }, []);

  // Connects to an app-managed Wi-Fi entry using its secure-stored password.
  const connectWifi = useCallback(async (wifi: SavedWifi) => {
    setBusyWifiId(wifi.id);
    setMessage('');
    try {
      const allowed = await requestWifiPermission();
      if (!allowed) {
        setMessage('Wi-Fi access was not allowed. You can enable it in app permissions.');
        return;
      }
      const password = await getWifiPassword(wifi);
      if (password === null) {
        setMessage(`The saved password for ${wifi.ssid} is unavailable. Add the network again.`);
        return;
      }
      setMessage(await requestWifiConnection(wifi, password));
    } catch (error) {
      setMessage(connectionErrorMessage(error));
    } finally {
      setBusyWifiId(null);
    }
  }, []);

  // Confirms and removes a Wi-Fi entry from app storage.
  const confirmRemoveWifi = useCallback((wifi: SavedWifi) => {
    Alert.alert('Remove Wi-Fi network?', `Remove ${wifi.ssid} from NeupApp?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          void deleteSavedWifi(wifi, savedWifis).then(setSavedWifis).then(() => {
            setMessage(`${wifi.ssid} removed from NeupApp.`);
          }).catch(() => {
            setMessage(`Could not remove ${wifi.ssid}.`);
          });
        },
      },
    ]);
  }, [savedWifis]);

  // Opens the add form for an unknown nearby network or connects to an app entry.
  const selectNearbyWifi = useCallback((wifi: NearbyWifi) => {
    const savedWifi = savedWifis.find((saved) => saved.ssid === wifi.SSID);
    if (savedWifi) {
      void connectWifi(savedWifi);
      return;
    }
    const isOpenNetwork = !wifi.capabilities?.includes('WPA') && !wifi.capabilities?.includes('WEP');
    router.push({ pathname: '/connectivity/add', params: { ssid: wifi.SSID, open: String(isOpenNetwork) } });
  }, [connectWifi, router, savedWifis]);

  return (
    <SafeAreaView edges={[]} style={styles.screen}>
      <CollapsibleHeaderScrollView
        header={(
          <View style={styles.header}>
            <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} hitSlop={10}>
              <Text name="title2" style={styles.backIcon}>‹</Text>
            </Pressable>
            <Text name="title" style={styles.title}>Connectivity</Text>
          </View>
        )}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.titleRow}>
          <View style={styles.titleCopy}>
            <Text name="title2" style={styles.heading}>Wi-Fi networks</Text>
            <Text name="regular" style={styles.description}>Nearby and app-added networks</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add Wi-Fi network"
            onPress={() => router.push('/connectivity/add')}
            style={({ pressed }) => [styles.addButton, pressed && styles.buttonPressed]}
          >
            <Text name="title3" style={styles.addButtonText}>＋</Text>
          </Pressable>
        </View>

        {Platform.OS === 'android' ? (
          <Pressable accessibilityRole="button" onPress={() => void openSavedWifiSettings()} style={styles.systemWifiRow}>
            <View style={styles.systemIcon}><Text name="regular" style={styles.systemGlyph}>⌁</Text></View>
            <View style={styles.networkCopy}>
              <Text name="title3" style={styles.networkName}>Device Wi-Fi settings</Text>
              <Text name="regular" style={styles.networkType}>View or share system-saved networks</Text>
            </View>
            <Text name="regular" style={styles.chevron}>›</Text>
          </Pressable>
        ) : null}

        <View style={styles.sectionHeading}>
          <Text name="title3" style={styles.sectionTitle}>Nearby networks</Text>
          {Platform.OS === 'android' ? (
            <Pressable accessibilityRole="button" disabled={isScanning} onPress={() => void scanWifis()}>
              <Text name="regular" style={styles.settingsLink}>{isScanning ? 'Scanning…' : 'Scan'}</Text>
            </Pressable>
          ) : null}
        </View>

        {Platform.OS === 'android' ? (
          nearbyWifis.length ? nearbyWifis.map((wifi) => (
            <Pressable
              key={wifi.BSSID || wifi.SSID}
              accessibilityRole="button"
              onPress={() => selectNearbyWifi(wifi)}
              style={({ pressed }) => [styles.nearbyRow, pressed && styles.rowPressed]}
            >
              <View style={styles.networkIcon}><Text name="regular" style={styles.networkGlyph}>⌁</Text></View>
              <View style={styles.networkCopy}>
                <Text name="title3" style={styles.networkName} numberOfLines={1}>{wifi.SSID || 'Hidden network'}</Text>
                <Text name="regular" style={styles.networkType}>{wifi.capabilities?.includes('WPA') || wifi.capabilities?.includes('WEP') ? 'Secured' : 'Open'} · {wifi.level} dBm</Text>
              </View>
              <Text name="regular" style={styles.nearbyAction}>{savedWifis.some((saved) => saved.ssid === wifi.SSID) ? 'Connect' : 'Add'} ›</Text>
            </Pressable>
          )) : (
            <Text name="regular" style={styles.emptyNearbyText}>{isScanning ? 'Looking for nearby networks…' : 'Tap Scan to find nearby Wi-Fi networks.'}</Text>
          )
        ) : (
          <Text name="regular" style={styles.emptyNearbyText}>Nearby scanning is available on Android. On iOS, add a network manually.</Text>
        )}

        <View style={styles.sectionHeading}>
          <Text name="title3" style={styles.sectionTitle}>Added in NeupApp</Text>
          <Pressable accessibilityRole="button" onPress={() => router.push('/connectivity/add')}>
            <Text name="regular" style={styles.settingsLink}>Add network</Text>
          </Pressable>
        </View>

        <View style={styles.networkList}>
          {savedWifis.length ? savedWifis.map((wifi) => (
            <View key={wifi.id} style={styles.wifiRow}>
              <View style={styles.networkIcon}><Text name="regular" style={styles.networkGlyph}>⌁</Text></View>
              <View style={styles.networkCopy}>
                <Text name="title3" style={styles.networkName} numberOfLines={1}>{wifi.ssid}</Text>
                <Text name="regular" style={styles.networkType}>{wifi.isOpen ? 'Open network' : 'Secured network'}</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                disabled={busyWifiId !== null}
                onPress={() => void connectWifi(wifi)}
                style={({ pressed }) => [styles.connectButton, pressed && styles.buttonPressed]}
              >
                <Text name="title3" style={styles.connectButtonText}>{busyWifiId === wifi.id ? '…' : 'Connect'}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${wifi.ssid}`} onPress={() => confirmRemoveWifi(wifi)} hitSlop={8}>
                <Text name="regular" style={styles.removeButton}>×</Text>
              </Pressable>
            </View>
          )) : (
            <View style={styles.emptyState}>
              <Text name="title3" style={styles.emptyTitle}>No networks added</Text>
              <Text name="regular" style={styles.emptyDescription}>Add a Wi-Fi network to connect from this page.</Text>
              <Pressable accessibilityRole="button" onPress={() => router.push('/connectivity/add')} style={styles.emptyAction}>
                <Text name="title3" style={styles.emptyActionText}>Add Wi-Fi network</Text>
              </Pressable>
            </View>
          )}
        </View>

        {message ? <Text accessibilityLiveRegion="polite" name="regular" style={styles.message}>{message}</Text> : null}

        <Text name="regular" style={styles.noteText}>
          Android may ask for location access to scan nearby networks and will manage connection approval. Device-saved networks can be viewed or shared in system Wi-Fi settings.
        </Text>
      </CollapsibleHeaderScrollView>
    </SafeAreaView>
  );
}

// Defines the Connectivity network list styling.
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  header: { minHeight: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24 },
  backIcon: { color: '#173d35', fontSize: 34, lineHeight: 38, marginRight: 16 },
  title: { color: '#173d35' },
  content: { paddingHorizontal: 24, paddingTop: 24, paddingBottom: 40 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
  titleCopy: { flex: 1 },
  heading: { color: '#173d35' },
  description: { color: '#70817c', fontSize: 14, lineHeight: 20, marginTop: 5 },
  addButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 16, backgroundColor: '#eaf2e3', marginLeft: 12 },
  addButtonText: { color: '#173d35', fontSize: 26, lineHeight: 30 },
  buttonPressed: { opacity: 0.72 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 24, marginBottom: 8 },
  sectionTitle: { color: '#173d35' },
  settingsLink: { color: '#287465', fontSize: 14 },
  nearbyRow: { minHeight: 68, flexDirection: 'row', alignItems: 'center', paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#e4eae6' },
  rowPressed: { opacity: 0.72 },
  nearbyAction: { color: '#287465', fontSize: 13, marginLeft: 10 },
  emptyNearbyText: { color: '#81918b', fontSize: 13, lineHeight: 19, paddingVertical: 12 },
  systemWifiRow: { minHeight: 72, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, borderRadius: 18, backgroundColor: '#f7f9f7', marginBottom: 14 },
  systemIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: '#eaf2e3' },
  systemGlyph: { color: '#173d35', fontSize: 26, transform: [{ rotate: '90deg' }] },
  chevron: { color: '#81918b', fontSize: 27, lineHeight: 30, marginLeft: 10 },
  networkList: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#e4eae6' },
  wifiRow: { minHeight: 76, flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#e4eae6' },
  networkIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f2f5f3' },
  networkGlyph: { color: '#52635d', fontSize: 26, transform: [{ rotate: '90deg' }] },
  networkCopy: { flex: 1, marginLeft: 12, marginRight: 8 },
  networkName: { color: '#173d35' },
  networkType: { color: '#70817c', fontSize: 12, marginTop: 3 },
  connectButton: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 12, backgroundColor: '#eaf2e3' },
  connectButtonText: { color: '#173d35', fontSize: 14 },
  removeButton: { color: '#70817c', fontSize: 25, lineHeight: 32, paddingLeft: 10 },
  emptyState: { alignItems: 'center', paddingHorizontal: 20, paddingVertical: 34 },
  emptyTitle: { color: '#173d35', textAlign: 'center' },
  emptyDescription: { color: '#70817c', fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 7 },
  emptyAction: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 14, backgroundColor: '#eaf2e3', marginTop: 16 },
  emptyActionText: { color: '#173d35', fontSize: 14 },
  message: { color: '#52635d', fontSize: 14, lineHeight: 21, marginTop: 14 },
  noteText: { color: '#81918b', fontSize: 12, lineHeight: 18, marginTop: 24 },
});
