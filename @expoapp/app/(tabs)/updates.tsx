import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CollapsibleHeaderScrollView } from '../../components/layout/collapsible-header-scroll-view';
import { useAuthSession } from '@neup/auth/AuthSessionProvider';
import { useUserInfo } from '@neup/auth/auth';
import { notification } from '@neup/logica/notification';
import { Text } from '@neup/components/ui/text';

type NotificationRecord = import('@neup/logica/notification').NotificationRecord;

// Formats API timestamps for the Updates list.
function formatNotificationDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString();
}

// Renders notifications returned by the Neup notification API.
export default function UpdatesTab() {
  const router = useRouter();
  const user = useUserInfo();
  const { loading: sessionLoading } = useAuthSession();
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  useFocusEffect(
    useCallback(() => {
      if (sessionLoading) return undefined;
      let active = true;

      // Fetches the signed-in account's notifications while this tab is focused.
      async function loadNotifications() {
        setLoading(true);
        setError('');
        if (!user.isAuthenticated || !user.account.id) {
          setNotifications([]);
          setLoading(false);
          return;
        }

        try {
          const response = await notification.get({
            accountId: user.account.id,
            connectionId: user.account.connectionId,
            limit: 50,
          });
          if (!response.ok || !response.body.success) {
            throw new Error(response.body.error_description || response.body.error || 'Notifications could not be loaded.');
          }
          if (active) setNotifications(Array.isArray(response.body.data) ? response.body.data : []);
        } catch (cause) {
          if (active) setError(cause instanceof Error ? cause.message : 'Notifications could not be loaded.');
        } finally {
          if (active) setLoading(false);
        }
      }

      void loadNotifications();
      return () => { active = false; };
    }, [refreshKey, sessionLoading, user.account.connectionId, user.account.id, user.isAuthenticated]),
  );

  const guest = !sessionLoading && !user.isAuthenticated;

  return (
    <SafeAreaView edges={[]} style={styles.screen}>
      <CollapsibleHeaderScrollView
        header={<Text name="title">Updates</Text>}
        headerStyle={styles.header}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={loading && !sessionLoading} onRefresh={() => setRefreshKey((value) => value + 1)} />}
      >
        {sessionLoading || loading ? (
          <View style={styles.statusCard}>
            <ActivityIndicator size="small" color="#173d35" />
            <Text name="regular" style={styles.statusText}>Loading updates…</Text>
          </View>
        ) : guest ? (
          <Pressable style={({ pressed }) => [styles.statusCard, pressed && styles.pressed]} onPress={() => router.push('/auth')}>
            <Text name="title3" style={styles.statusTitle}>Sign in to view your updates</Text>
            <Text name="regular" style={styles.statusText}>Your account notifications will appear here.</Text>
          </Pressable>
        ) : error ? (
          <Pressable style={({ pressed }) => [styles.statusCard, pressed && styles.pressed]} onPress={() => setRefreshKey((value) => value + 1)}>
            <Text name="title3" style={styles.statusTitle}>Couldn’t load updates</Text>
            <Text name="regular" style={styles.statusText}>{error}</Text>
            <Text name="title3" style={styles.retry}>Tap to retry</Text>
          </Pressable>
        ) : notifications.length === 0 ? (
          <View style={styles.statusCard}>
            <View style={styles.emptyIcon}><Text name="regular" style={styles.bell}>♧</Text></View>
            <Text name="title3" style={styles.statusTitle}>You’re all caught up</Text>
            <Text name="regular" style={styles.statusText}>New notifications will show up here.</Text>
          </View>
        ) : (
          <View style={styles.notificationList}>
            {notifications.map((notification) => (
              <View key={notification.id} style={[styles.notificationCard, !notification.read && styles.unreadCard]}>
                <View style={styles.notificationTop}>
                  <Text name="title3" style={styles.notificationTitle} numberOfLines={2}>
                    {notification.title || notification.type || 'Update'}
                  </Text>
                  {!notification.read && <View accessibilityLabel="Unread" style={styles.unreadDot} />}
                </View>
                {notification.message ? <Text name="regular" style={styles.message}>{notification.message}</Text> : null}
                <View style={styles.notificationFooter}>
                  {notification.type ? <Text name="caption" style={styles.type}>{notification.type}</Text> : <View />}
                  <Text name="caption" style={styles.date}>{formatNotificationDate(notification.createdAt)}</Text>
                </View>
              </View>
            ))}
          </View>
        )}
      </CollapsibleHeaderScrollView>
    </SafeAreaView>
  );
}

// Styles the account notification feed and its loading and empty states.
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  header: { paddingHorizontal: 24, paddingTop: 72, paddingBottom: 12, backgroundColor: '#fff' },
  content: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 32 },
  statusCard: { minHeight: 150, justifyContent: 'center', alignItems: 'center', padding: 24, borderRadius: 20, backgroundColor: '#f5f8f5' },
  statusTitle: { color: '#173d35', textAlign: 'center' },
  statusText: { color: '#70817c', textAlign: 'center', marginTop: 7 },
  retry: { color: '#287465', marginTop: 12 },
  emptyIcon: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center', marginBottom: 12, borderRadius: 17, backgroundColor: '#eaf2e3' },
  bell: { color: '#173d35', fontSize: 27 },
  notificationList: { gap: 10 },
  notificationCard: { padding: 16, borderWidth: 1, borderColor: '#e3ebe6', borderRadius: 16, backgroundColor: '#fff' },
  unreadCard: { borderColor: '#c8dac1', backgroundColor: '#fbfdf9' },
  notificationTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  notificationTitle: { flex: 1, color: '#173d35' },
  unreadDot: { width: 9, height: 9, marginTop: 5, borderRadius: 5, backgroundColor: '#658b4f' },
  message: { color: '#52635d', marginTop: 8, lineHeight: 21 },
  notificationFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 13 },
  type: { color: '#658b4f', textTransform: 'capitalize' },
  date: { color: '#81918b', textAlign: 'right' },
  pressed: { opacity: 0.75 },
});
