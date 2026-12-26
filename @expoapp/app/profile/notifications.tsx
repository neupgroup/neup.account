import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { PermissionsAndroid, Platform, Pressable, StyleSheet, View } from 'react-native';
import { CollapsibleHeaderScrollView } from '../../components/layout/collapsible-header-scroll-view';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '@neup/components/ui/text';
import {
  hasNotificationAccess,
  openNotificationAccessSettings,
} from 'notification-access';

// Explains notification history availability across devices.
export default function NotificationsPage() {
  const router = useRouter();
  const isAndroid = Platform.OS === 'android';
  const [notificationAccess, setNotificationAccess] = useState<'checking' | 'granted' | 'notGranted' | 'unsupported'>('checking');
  const [sendPermission, setSendPermission] = useState<'checking' | 'granted' | 'denied'>('checking');
  const [permissionError, setPermissionError] = useState('');

  useFocusEffect(
    useCallback(() => {
      if (!isAndroid) return;
      let active = true;

      // Requests notification posting permission before checking listener access.
      async function requestSendPermissionThenCheckListener() {
        let isSendPermissionGranted = true;
        if (Number(Platform.Version) >= 33) {
          try {
            const permission = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
            const existingPermission = await PermissionsAndroid.check(permission);
            const permissionResult = existingPermission
              ? PermissionsAndroid.RESULTS.GRANTED
              : await PermissionsAndroid.request(permission);
            isSendPermissionGranted = permissionResult === PermissionsAndroid.RESULTS.GRANTED;
          } catch {
            isSendPermissionGranted = false;
          }
        }

        if (!active) return;
        setSendPermission(isSendPermissionGranted ? 'granted' : 'denied');
        const access = hasNotificationAccess();
        setNotificationAccess(access === null ? 'unsupported' : access ? 'granted' : 'notGranted');
      }

      setSendPermission('checking');
      setNotificationAccess('checking');
      void requestSendPermissionThenCheckListener();

      return () => {
        active = false;
      };
    }, [isAndroid]),
  );

  // Sends the user to Android settings to grant notification listener access.
  async function requestNotificationAccess() {
    setPermissionError('');
    try {
      await openNotificationAccessSettings();
    } catch (error) {
      const details = error instanceof Error ? error.message : String(error);
      setPermissionError(`Could not open notification access settings. ${details}`);
    }
  }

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
            <Text name="title" style={styles.title}>Notifications</Text>
          </View>
        )}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {isAndroid && sendPermission === 'checking' ? (
          <View style={styles.permissionCard}>
            <Text name="regular" style={styles.permissionStatus}>Requesting notification permission…</Text>
          </View>
        ) : isAndroid && sendPermission === 'denied' ? (
          <View style={styles.permissionCard}>
            <View style={styles.emptyIcon}>
              <Text name="regular" style={styles.bell}>♧</Text>
            </View>
            <Text name="title2" style={styles.emptyTitle}>Notifications are turned off</Text>
            <Text name="regular" style={styles.description}>
              Allow NeupApp to send notifications in Android settings. Notification access is checked after this permission step.
            </Text>
          </View>
        ) : isAndroid && notificationAccess === 'unsupported' ? (
          <View style={styles.permissionCard}>
            <View style={styles.emptyIcon}>
              <Text name="regular" style={styles.bell}>♧</Text>
            </View>
            <Text name="title2" style={styles.emptyTitle}>Update the Android app</Text>
            <Text name="regular" style={styles.description}>
              Notification access isn’t included in this installed build yet. Rebuild and reinstall the Android app to enable it.
            </Text>
          </View>
        ) : isAndroid && notificationAccess === 'notGranted' ? (
          <View style={styles.permissionCard}>
            <View style={styles.emptyIcon}>
              <Text name="regular" style={styles.bell}>♧</Text>
            </View>
            <Text name="title2" style={styles.emptyTitle}>Allow notification access</Text>
            <Text name="regular" style={styles.description}>
              Turn on NeupApp in Android notification access settings to receive notifications from apps on this device.
            </Text>
            {notificationAccess === 'checking' ? (
              <Text name="regular" style={styles.permissionStatus}>Checking access…</Text>
            ) : (
              <Pressable
                accessibilityRole="button"
                onPress={() => void requestNotificationAccess()}
                style={({ pressed }) => [styles.primaryButton, pressed && styles.primaryButtonPressed]}
              >
                <Text name="title3" style={styles.primaryButtonText}>Open notification settings</Text>
              </Pressable>
            )}
            {permissionError ? <Text name="regular" style={styles.errorText}>{permissionError}</Text> : null}
          </View>
        ) : (
          <>
            <View style={styles.emptyIcon}>
              <Text name="regular" style={styles.bell}>♧</Text>
            </View>
            <Text name="title2" style={styles.emptyTitle}>Your notifications will appear here</Text>
            <Text name="regular" style={styles.description}>
              {isAndroid
                ? 'Notification access is enabled on this device. Notifications will appear here when notification collection is available.'
                : 'This inbox can show notifications sent by NeupApp on this device. Notifications from your other devices will appear here when cross-device sync is available.'}
            </Text>
          </>
        )}

        <View style={styles.infoCard}>
          <Text name="title3" style={styles.infoTitle}>About notification access</Text>
          <Text name="regular" style={styles.infoText}>
            {isAndroid
              ? 'Notification access lets NeupApp receive notifications posted on this Android device. Notifications from your other devices still need a supported sync service.'
              : 'iOS doesn’t provide apps with access to notifications posted by other apps. Cross-device notification history also needs a supported sync service.'}
          </Text>
        </View>
      </CollapsibleHeaderScrollView>
    </SafeAreaView>
  );
}

// Styles the cross-device notifications inbox.
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  header: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
    gap: 14,
  },
  backIcon: { color: '#173d35', fontSize: 32, lineHeight: 36 },
  title: { color: '#173d35' },
  content: { flexGrow: 1, alignItems: 'center', paddingHorizontal: 24, paddingTop: 52, paddingBottom: 32 },
  permissionCard: { width: '100%', alignItems: 'center' },
  emptyIcon: {
    width: 72,
    height: 72,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
    backgroundColor: '#eaf2e3',
  },
  bell: { color: '#173d35', fontSize: 34 },
  emptyTitle: { color: '#173d35', textAlign: 'center', marginTop: 22 },
  description: { color: '#70817c', textAlign: 'center', fontSize: 14, lineHeight: 21, marginTop: 10 },
  primaryButton: {
    width: '100%',
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    marginTop: 24,
    borderRadius: 14,
    backgroundColor: '#173d35',
  },
  primaryButtonPressed: { opacity: 0.78 },
  primaryButtonText: { color: '#fff' },
  permissionStatus: { color: '#70817c', fontSize: 13, marginTop: 22 },
  errorText: { color: '#a33c32', textAlign: 'center', fontSize: 13, lineHeight: 19, marginTop: 12 },
  infoCard: {
    alignSelf: 'stretch',
    padding: 16,
    marginTop: 36,
    borderRadius: 16,
    backgroundColor: '#f7f9f7',
  },
  infoTitle: { color: '#173d35' },
  infoText: { color: '#70817c', fontSize: 13, lineHeight: 20, marginTop: 7 },
});
