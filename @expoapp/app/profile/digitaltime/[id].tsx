import { CollapsibleHeaderScrollView } from '../../../components/layout/collapsible-header-scroll-view';
import { useCallback, useState } from 'react';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '@neup/components/ui/text';
import logger from '@neup/logica/logger';
import { Platform } from 'react-native';
import { hasUsageAccess, queryAppUsageDetails, type NativeAppUsageDetails } from '../../../modules/digital-time-settings';

// Shows Android Usage Access metrics for one selected application.
export default function DigitalTimeAppDetailsPage() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const packageName = Array.isArray(id) ? id[0] : id;
  const [period, setPeriod] = useState<'Today' | 'This week'>('Today');
  const [details, setDetails] = useState<NativeAppUsageDetails | null>(null);
  const [hasAccess, setHasAccess] = useState(false);
  const [loadError, setLoadError] = useState(false);

  // Loads current usage data from Android whenever the detail page is opened.
  const refreshDetails = useCallback(async () => {
    const granted = Platform.OS === 'android' && hasUsageAccess();
    setHasAccess(granted);
    setLoadError(false);
    if (!granted || !packageName) {
      setDetails(null);
      return;
    }

    const range = getDetailRange(period);
    try {
      const result = await queryAppUsageDetails(packageName, range.start.getTime(), range.end.getTime());
      setDetails(result);
    } catch (error) {
      setLoadError(true);
      void logDigitalTimeError(error, 'load_app_usage_details');
    }
  }, [packageName, period]);

  useFocusEffect(useCallback(() => {
    void refreshDetails();
  }, [refreshDetails]));

  const appName = details?.appName ?? packageName ?? 'App details';

  return (
    <SafeAreaView edges={[]} style={styles.screen}>
      <CollapsibleHeaderScrollView
        header={(
          <View style={styles.header}>
            <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={styles.backButton}>
              <Text name="regular" style={styles.backGlyph}>‹</Text>
            </Pressable>
            <Text name="title" numberOfLines={1} style={styles.title}>{appName}</Text>
            <View style={styles.headerSpacer} />
          </View>
        )}
        headerStyle={styles.headerContainer}
        contentContainerStyle={styles.content}
      >
        <Text name="regular" style={styles.subtitle}>{packageName ?? 'Application usage details'}</Text>

        <View style={styles.periodSwitch}>
          {(['Today', 'This week'] as const).map((option) => (
            <Pressable
              key={option}
              accessibilityRole="button"
              accessibilityState={{ selected: period === option }}
              onPress={() => setPeriod(option)}
              style={[styles.periodOption, period === option && styles.periodSelected]}
            >
              <Text name="regular" style={[styles.periodText, period === option && styles.periodTextSelected]}>{option}</Text>
            </Pressable>
          ))}
        </View>

        {hasAccess ? (
          <>
            {loadError ? <View style={styles.infoCard}><Text name="regular" style={styles.infoText}>Usage details could not be loaded. Reopen this page to try again.</Text></View> : null}
            <View style={styles.metricGrid}>
              <MetricCard label="APP OPENS" value={details ? String(details.openCount) : '—'} description="Times it came to the foreground" />
              <MetricCard label="TIME IN APP" value={details ? formatDuration(details.durationSeconds) : '—'} description="Foreground duration" />
              <MetricCard label="DAYS USED" value={details ? String(details.activeDays) : '—'} description={period === 'Today' ? 'In this period' : 'This calendar week'} />
              <MetricCard label="LAST OPENED" value={details?.lastUsedMillis ? formatLastUsed(details.lastUsedMillis) : '—'} description="Most recent recorded use" />
            </View>
            <View style={styles.infoCard}>
              <Text name="title3" style={styles.infoTitle}>Notifications sent</Text>
              <Text name="regular" style={styles.infoText}>Not available with the current Usage Access permission. Android requires separate notification access to observe notifications posted by other apps.</Text>
            </View>
            <View style={styles.infoCard}>
              <Text name="title3" style={styles.infoTitle}>Website activity</Text>
              <Text name="regular" style={styles.infoText}>Usage Access reports time in this app, but it cannot identify the websites opened inside it.</Text>
            </View>
          </>
        ) : (
          <View style={styles.infoCard}>
            <Text name="title3" style={styles.infoTitle}>Usage Access is unavailable</Text>
            <Text name="regular" style={styles.infoText}>Grant Android Usage Access to view app opens and foreground time for this device.</Text>
          </View>
        )}
      </CollapsibleHeaderScrollView>
    </SafeAreaView>
  );
}

// Renders one compact usage metric card.
function MetricCard({ label, value, description }: { label: string; value: string; description: string }) {
  return (
    <View style={styles.metricCard}>
      <Text name="regular" style={styles.metricLabel}>{label}</Text>
      <Text name="title1" style={styles.metricValue}>{value}</Text>
      <Text name="regular" style={styles.metricDescription}>{description}</Text>
    </View>
  );
}

// Creates a local calendar range for the selected detail period.
function getDetailRange(period: 'Today' | 'This week') {
  const end = new Date();
  const start = new Date(end);
  start.setHours(0, 0, 0, 0);
  if (period === 'Today') return { start, end };
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return { start, end };
}

// Formats foreground seconds as whole hours and minutes.
function formatDuration(totalSeconds: number) {
  const totalMinutes = Math.floor(totalSeconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${totalMinutes}m`;
}

// Formats the latest usage timestamp in the device's local timezone.
function formatLastUsed(timestamp: number) {
  return new Date(timestamp).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

// Logs detail page failures using the shared app logger.
async function logDigitalTimeError(error: unknown, action: string) {
  await logger().type('digital_time').error({
    error: error instanceof Error
      ? { name: error.name, message: error.message, stack: error.stack }
      : { message: String(error) },
    context: { action, screen: '/profile/digitaltime/[id]', platform: Platform.OS },
  }).catch(() => undefined);
}

// Styles the app detail report and its unavailable-data explanations.
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f7f9f7' },
  content: { paddingHorizontal: 22, paddingTop: 8, paddingBottom: 36 },
  headerContainer: { paddingHorizontal: 22 },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 48 },
  backButton: { width: 40, height: 40, alignItems: 'flex-start', justifyContent: 'center' },
  backGlyph: { color: '#173d35', fontSize: 34, lineHeight: 38 },
  title: { color: '#173d35', flex: 1 },
  headerSpacer: { width: 40 },
  subtitle: { color: '#70817c', fontSize: 12, marginTop: 5 },
  periodSwitch: { flexDirection: 'row', alignSelf: 'flex-start', padding: 4, marginTop: 22, marginBottom: 18, borderRadius: 13, backgroundColor: '#eaf0eb' },
  periodOption: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 10 },
  periodSelected: { backgroundColor: '#173d35' },
  periodText: { color: '#70817c', fontSize: 13 },
  periodTextSelected: { color: '#fff' },
  metricGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 },
  metricCard: { width: '48%', minHeight: 132, padding: 15, borderRadius: 18, backgroundColor: '#fff' },
  metricLabel: { color: '#82928a', fontSize: 9, letterSpacing: 0.8 },
  metricValue: { color: '#173d35', marginTop: 13 },
  metricDescription: { color: '#8a9993', fontSize: 10, lineHeight: 15, marginTop: 5 },
  infoCard: { padding: 17, marginTop: 13, borderRadius: 17, backgroundColor: '#fff' },
  infoTitle: { color: '#173d35', fontSize: 14 },
  infoText: { color: '#70817c', fontSize: 12, lineHeight: 18, marginTop: 6 },
});
