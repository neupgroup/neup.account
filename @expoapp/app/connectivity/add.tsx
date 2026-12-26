import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { CollapsibleHeaderScrollView } from '../../components/layout/collapsible-header-scroll-view';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Input } from '@neup/components/ui/input';
import { Text } from '@neup/components/ui/text';
import {
  createSavedWifi,
  loadSavedWifis,
  persistWifi,
} from '../../services/wifi';

// Renders the form for adding a secured or open Wi-Fi network to NeupApp.
export default function AddWifiPage() {
  const router = useRouter();
  const params = useLocalSearchParams<{ ssid?: string | string[]; open?: string | string[] }>();
  const initialSsid = typeof params.ssid === 'string' ? params.ssid : '';
  const initialOpen = params.open === 'true';
  const [ssid, setSsid] = useState(initialSsid);
  const [password, setPassword] = useState('');
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [isOpen, setIsOpen] = useState(initialOpen);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState('');

  // Stores the network and returns to the list where the user can connect to it.
  async function addWifi() {
    const trimmedSsid = ssid.trim();
    if (!trimmedSsid) {
      setMessage('Enter a Wi-Fi network name.');
      return;
    }
    if (!isOpen && password.length < 8) {
      setMessage('Enter a password with at least 8 characters, or choose Open network.');
      return;
    }

    setIsSaving(true);
    setMessage('');
    try {
      const savedWifi = createSavedWifi(trimmedSsid, isOpen);
      const savedWifis = await loadSavedWifis();
      await persistWifi(savedWifi, password, savedWifis);
      router.back();
    } catch {
      setMessage('Could not add this network. Check the details and try again.');
    } finally {
      setIsSaving(false);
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
            <Text name="title" style={styles.title}>Add Wi-Fi network</Text>
          </View>
        )}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text name="title2" style={styles.heading}>Network details</Text>
        <Text name="regular" style={styles.description}>
          Save a network here, then tap Connect from your Wi-Fi list.
        </Text>

        <View style={styles.formCard}>
          <Text name="title3" style={styles.label}>Network name</Text>
          <Input
            accessibilityLabel="Wi-Fi network name"
            autoCapitalize="none"
            autoCorrect={false}
            onChangeText={setSsid}
            placeholder="SSID"
            placeholderTextColor="#81918b"
            returnKeyType="next"
            style={styles.input}
            value={ssid}
          />

          {!isOpen ? (
            <>
              <Text name="title3" style={[styles.label, styles.passwordLabel]}>Password</Text>
              <Input
                accessibilityLabel="Wi-Fi password"
                autoCapitalize="none"
                autoCorrect={false}
                onChangeText={setPassword}
                placeholder="Enter network password"
                placeholderTextColor="#81918b"
                secureTextEntry={!isPasswordVisible}
                postIcon={(
                  <PasswordEye
                    crossed={isPasswordVisible}
                    onPress={() => setIsPasswordVisible((visible) => !visible)}
                  />
                )}
                style={styles.input}
                value={password}
              />
            </>
          ) : null}

          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: isOpen }}
            onPress={() => setIsOpen((value) => !value)}
            style={styles.openNetworkToggle}
          >
            <View style={[styles.checkbox, isOpen && styles.checkboxSelected]}>
              {isOpen ? <Text name="regular" style={styles.checkmark}>✓</Text> : null}
            </View>
            <Text name="regular" style={styles.toggleText}>Open network (no password)</Text>
          </Pressable>
        </View>

        {message ? <Text accessibilityLiveRegion="polite" name="regular" style={styles.message}>{message}</Text> : null}

        <Pressable
          accessibilityRole="button"
          disabled={isSaving}
          onPress={() => void addWifi()}
          style={({ pressed }) => [styles.primaryButton, (pressed || isSaving) && styles.buttonPressed]}
        >
          <Text name="title3" style={styles.primaryButtonText}>{isSaving ? 'Saving…' : 'Add network'}</Text>
        </Pressable>

        <Text name="regular" style={styles.noteText}>
          Networks and passwords stay in app memory until the app closes. Connecting may require approval from your device.
        </Text>
      </CollapsibleHeaderScrollView>
    </SafeAreaView>
  );
}

// Draws the eye icon used to reveal or conceal the Wi-Fi password.
function PasswordEye({ crossed, onPress }: { crossed: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={crossed ? 'Hide password' : 'Show password'}
      accessibilityState={{ selected: !crossed }}
      onPress={onPress}
      hitSlop={8}
      style={styles.eyeIcon}
    >
      <View style={styles.eyeOutline}>
        <View style={styles.eyePupil} />
      </View>
      {crossed ? <View style={styles.eyeSlash} /> : null}
    </Pressable>
  );
}

// Defines the Add Wi-Fi network page styling.
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  header: { minHeight: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24 },
  backIcon: { color: '#173d35', fontSize: 34, lineHeight: 38, marginRight: 16 },
  title: { color: '#173d35' },
  content: { paddingHorizontal: 24, paddingTop: 24, paddingBottom: 40 },
  heading: { color: '#173d35' },
  description: { color: '#70817c', fontSize: 15, lineHeight: 22, marginTop: 7 },
  formCard: { padding: 18, borderRadius: 20, backgroundColor: '#f7f9f7', marginTop: 24 },
  label: { color: '#52635d', fontSize: 14 },
  passwordLabel: { marginTop: 18 },
  input: {
    minHeight: 52,
    marginTop: 8,
  },
  openNetworkToggle: { flexDirection: 'row', alignItems: 'center', marginTop: 18 },
  checkbox: { width: 21, height: 21, borderWidth: 1, borderColor: '#81918b', borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  checkboxSelected: { borderColor: '#173d35', backgroundColor: '#173d35' },
  checkmark: { color: '#fff', fontSize: 14, lineHeight: 18 },
  toggleText: { color: '#52635d', fontSize: 14, marginLeft: 10 },
  message: { color: '#52635d', fontSize: 14, lineHeight: 21, marginTop: 14 },
  primaryButton: { minHeight: 54, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, borderRadius: 18, backgroundColor: '#173d35', marginTop: 20 },
  buttonPressed: { opacity: 0.75 },
  primaryButtonText: { color: '#fff' },
  noteText: { color: '#81918b', fontSize: 13, lineHeight: 19, marginTop: 18 },
  eyeIcon: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  eyeOutline: { width: 18, height: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: '#52635d', borderRadius: 10 },
  eyePupil: { width: 5, height: 5, borderRadius: 3, backgroundColor: '#52635d' },
  eyeSlash: { position: 'absolute', width: 22, height: 1.5, backgroundColor: '#52635d', transform: [{ rotate: '-42deg' }] },
});
