import { CollapsibleHeaderScrollView } from '../../components/layout/collapsible-header-scroll-view';
import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { AppState, Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '@neup/components/ui/text';
import { getDigitalTimeDailySummary, getDigitalTimeSummary, replaceDeviceDigitalTimeEntries } from '../../database/digital-time';
import { hasUsageAccess, openUsageAccessSettings, queryUsageStats } from '../../modules/digital-time-settings';
import { Platform } from 'react-native';
import logger from '@neup/logica/logger';
import { BottomSheet } from '../../components/ui/bottom-sheet';

type DigitalTimeSummaryRow = {
  app_identifier: string;
  app_name: string;
  website_host: string | null;
  duration_seconds: number;
};

type DigitalTimeDailyRow = {
  usage_date: string;
  duration_seconds: number;
};

// Displays the Digital Time report and explains how to enable device usage access.
export default function DigitalTimePage() {
  const router = useRouter();
  const [period, setPeriod] = useState<'Today' | 'This week'>('Today');
  const [summary, setSummary] = useState<DigitalTimeSummaryRow[]>([]);
  const [dailySummary, setDailySummary] = useState<DigitalTimeDailyRow[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [usageAccess, setUsageAccess] = useState<boolean | null>(null);
  const [isReportLoading, setIsReportLoading] = useState(true);
  const isRefreshing = useRef(false);

  // Refreshes Android permission state, imports usage totals, and reads SQLite.
  const refreshDigitalTimeReport = useCallback(async () => {
    if (isRefreshing.current) return;
    isRefreshing.current = true;
    setIsReportLoading(true);
    const range = getPeriodRange(period);

    try {
      const hasAccess = Platform.OS === 'android' && hasUsageAccess();
      setUsageAccess(hasAccess);

      if (hasAccess) {
        const nativeEntries = await queryUsageStats(
          new Date(range.start).getTime(),
          new Date(range.end).getTime(),
        );
        await replaceDeviceDigitalTimeEntries(range, nativeEntries.map((entry) => ({
          appIdentifier: entry.packageName,
          appName: entry.appName,
          websiteHost: null,
          startedAt: new Date(entry.dayStartMillis).toISOString(),
          endedAt: new Date(entry.dayEndMillis).toISOString(),
          durationSeconds: entry.durationSeconds,
          source: 'device',
        })));
      }

      const [summaryRows, dailyRows] = await Promise.all([
        getDigitalTimeSummary(range),
        getDigitalTimeDailySummary(range),
      ]);
      setSummary(summaryRows);
      setDailySummary(dailyRows);
      setErrorMessage(null);
    } catch (error) {
      const description = error instanceof Error ? error.message : 'Device usage could not be read.';
      void logDigitalTimeError(error, 'refresh_usage_report');
      setErrorMessage(description);
    } finally {
      isRefreshing.current = false;
      setIsReportLoading(false);
    }
  }, [period]);

  useFocusEffect(useCallback(() => {
    let focused = true;
    const refresh = () => {
      if (focused) void refreshDigitalTimeReport();
    };
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });

    refresh();
    return () => {
      focused = false;
      subscription.remove();
    };
  }, [refreshDigitalTimeReport]));

  const visibleSummary = summary.filter((item) => item.duration_seconds >= 1);
  const totalSeconds = visibleSummary.reduce((total, item) => total + item.duration_seconds, 0);
  const chartDays = getChartDays(period, dailySummary);
  const maxChartSeconds = Math.max(1, ...chartDays.map((day) => day.durationSeconds));

  // Opens Android's Usage Access settings or explains why they are unavailable.
  async function handleOpenUsageSettings() {
    if (Platform.OS !== 'android') {
      const error = new Error('Usage Access settings are only available on Android.');
      void logDigitalTimeError(error, 'unsupported_platform');
      setErrorMessage(error.message);
      return;
    }

    try {
      await openUsageAccessSettings();
    } catch (error) {
      const description = error instanceof Error ? error.message : 'Android settings could not be opened.';
      void logDigitalTimeError(error, 'open_usage_access_settings');
      setErrorMessage(description);
    }
  }

  // Sends Digital Time errors to the shared logica logger with screen context.
  async function logDigitalTimeError(error: unknown, action: string) {
    await logger().type('digital_time').error({
      error: error instanceof Error
        ? { name: error.name, message: error.message, stack: error.stack }
        : { message: String(error) },
      context: { action, screen: '/profile/digitaltime', platform: Platform.OS },
    }).catch(() => undefined);
  }

  return (
    <SafeAreaView edges={[]} style={styles.screen}>
      <CollapsibleHeaderScrollView
        header={(
          <View style={styles.header}>
            <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={styles.backButton}>
              <Text name="regular" style={styles.backGlyph}>‹</Text>
            </Pressable>
            <Text name="title" style={styles.title}>Digital Time</Text>
            <View style={styles.headerSpacer} />
          </View>
        )}
        headerStyle={styles.headerContainer}
        contentContainerStyle={styles.content}
      >

        <Text name="regular" style={styles.subtitle}>Understand how you spend time on your device.</Text>

        {usageAccess === true ? (
          <>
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

            <View style={styles.summaryCard}>
              <Text name="regular" style={styles.summaryLabel}>{period === 'Today' ? 'TOTAL SCREEN TIME TODAY' : 'TOTAL SCREEN TIME THIS WEEK'}</Text>
              <Text name="title1" style={styles.summaryValue}>{formatDuration(totalSeconds)}</Text>
              <Text name="regular" style={styles.summaryHint}>App usage recorded on this device</Text>
              <View style={styles.chartPlaceholder}>
                {chartDays.length ? chartDays.map((day) => (
                  <View key={day.key} style={styles.chartColumn}>
                    <View style={[styles.chartBar, { height: Math.max(3, (day.durationSeconds / maxChartSeconds) * 86) }]} />
                    <Text name="regular" style={styles.chartLabel}>{day.label}</Text>
                  </View>
                )) : <Text name="regular" style={styles.chartEmpty}>No daily usage recorded in this period</Text>}
              </View>
            </View>
          </>
        ) : null}

        {Platform.OS === 'android' && usageAccess === false ? <View style={styles.accessCard}>
          <View style={styles.accessIcon}><Text name="regular" style={styles.accessGlyph}>◷</Text></View>
          <Text name="title3" style={styles.accessTitle}>Connect device usage</Text>
          <Text name="regular" style={styles.accessDescription}>
            Allow Digital Time to read app usage on this Android device. Android will open Usage Access settings so you can grant access.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={handleOpenUsageSettings}
            style={({ pressed }) => [styles.actionButton, pressed && styles.actionPressed]}
          >
            <Text name="regular" style={styles.actionText}>Open usage settings</Text>
          </Pressable>
          <Text name="regular" style={styles.privacyNote}>Your usage data stays on this device.</Text>
        </View> : null}
        {Platform.OS === 'android' && usageAccess === true ? (
          <Text name="regular" style={styles.accessEnabled}>Usage Access enabled · updated when this page opens</Text>
        ) : null}

        {usageAccess === true || (usageAccess === null && isReportLoading) ? <View style={styles.appsSection}>
          <View style={styles.appsHeading}>
            <Text name="title3" style={styles.appsTitle}>Apps and websites</Text>
            <Text name="regular" style={styles.appsRange}>{period === 'Today' ? 'Today' : '7 days'}</Text>
          </View>
          {isReportLoading ? <DigitalTimeAppSkeletonList /> : visibleSummary.length ? <Text name="regular" style={styles.appDetailsHint}>Tap an app to see opens and other usage details.</Text> : null}
          {!isReportLoading && visibleSummary.length ? visibleSummary.map((item) => (
            <Pressable
              key={`${item.app_identifier}:${item.website_host ?? ''}`}
              accessibilityRole="button"
              accessibilityLabel={`View ${item.app_name} usage details`}
              onPress={() => router.push(`/profile/digitaltime/${encodeURIComponent(item.app_identifier)}`)}
              style={({ pressed }) => [styles.usageRow, pressed && styles.actionPressed]}
            >
              <View style={styles.appIcon}><Text name="regular" style={styles.appGlyph}>{item.app_name.slice(0, 1).toUpperCase()}</Text></View>
              <View style={styles.appCopy}>
                <Text name="title3" style={styles.appName}>{item.website_host ?? item.app_name}</Text>
                {item.website_host ? <Text name="regular" style={styles.appDetail}>{item.app_name}</Text> : null}
              </View>
              <Text name="regular" style={styles.appDuration}>{formatDuration(item.duration_seconds)}</Text>
              <Text name="regular" style={styles.appChevron}>›</Text>
            </Pressable>
          )) : !isReportLoading ? (
            <View style={styles.emptyCard}>
              <Text name="regular" style={styles.emptyText}>No app usage has been recorded for this period yet.</Text>
            </View>
          ) : null}
        </View> : null}

      </CollapsibleHeaderScrollView>
      <BottomSheet visible={Boolean(errorMessage)} onClose={() => setErrorMessage(null)}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              onPress={() => setErrorMessage(null)}
              style={styles.sheetClose}
            >
              <Text name="regular" style={styles.sheetCloseGlyph}>×</Text>
            </Pressable>
            <View style={styles.errorIcon}>
              <Text name="regular" style={styles.errorIconGlyph}>!</Text>
            </View>
            <Text name="title3" style={styles.sheetTitle}>Could not open usage settings</Text>
            <Text name="regular" style={styles.sheetDescription}>{errorMessage}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => setErrorMessage(null)}
              style={({ pressed }) => [styles.sheetButton, pressed && styles.actionPressed]}
            >
              <Text name="regular" style={styles.actionText}>Got it</Text>
            </Pressable>
      </BottomSheet>
    </SafeAreaView>
  );
}

// Shows placeholder app rows while the initial device usage report is loading.
function DigitalTimeAppSkeletonList() {
  return (
    <View accessibilityLabel="Loading app usage" accessibilityState={{ busy: true }}>
      {Array.from({ length: 4 }, (_, index) => (
        <View key={index} style={styles.skeletonRow}>
          <View style={styles.skeletonIcon} />
          <View style={styles.skeletonCopy}>
            <View style={styles.skeletonName} />
            <View style={styles.skeletonSubtitle} />
          </View>
          <View style={styles.skeletonDuration} />
        </View>
      ))}
    </View>
  );
}

// Builds actual day bars from SQLite totals without inserting sample values.
function getChartDays(period: 'Today' | 'This week', totals: DigitalTimeDailyRow[]) {
  if (period === 'Today') {
    const todayKey = getLocalDateKey(new Date());
    const today = totals.find((row) => row.usage_date === todayKey);
    return today ? [{ key: todayKey, label: 'Today', durationSeconds: today.duration_seconds }] : [];
  }

  const now = new Date();
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));

  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    const key = getLocalDateKey(date);
    const total = totals.find((row) => row.usage_date === key);
    return {
      key,
      label: ['M', 'T', 'W', 'T', 'F', 'S', 'S'][index],
      durationSeconds: total?.duration_seconds ?? 0,
    };
  });
}

// Formats a date with the device's local calendar, matching the SQLite report.
function getLocalDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Creates the local calendar range used by the selected Digital Time report.
function getPeriodRange(period: 'Today' | 'This week') {
  const now = new Date();
  const start = new Date(now);

  if (period === 'Today') {
    start.setHours(0, 0, 0, 0);
  } else {
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  }

  return { start: start.toISOString(), end: now.toISOString() };
}

// Formats stored seconds as a compact minutes and hours duration.
function formatDuration(totalSeconds: number) {
  const seconds = Math.floor(totalSeconds);
  if (seconds < 60) return `${seconds}s`;

  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;

  if (hours > 0) return `${hours}h ${remainingMinutes}m`;
  return `${minutes}m`;
}

// Styles the Digital Time report, usage access prompt, and empty report state.
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f7f9f7' },
  content: { paddingHorizontal: 22, paddingTop: 8, paddingBottom: 36 },
  headerContainer: { paddingHorizontal: 22 },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 48 },
  backButton: { width: 40, height: 40, alignItems: 'flex-start', justifyContent: 'center' },
  backGlyph: { color: '#173d35', fontSize: 34, lineHeight: 38 },
  title: { color: '#173d35', flex: 1 },
  headerSpacer: { width: 40 },
  subtitle: { color: '#70817c', fontSize: 14, lineHeight: 20, marginTop: 8 },
  periodSwitch: { flexDirection: 'row', alignSelf: 'flex-start', padding: 4, marginTop: 22, borderRadius: 13, backgroundColor: '#eaf0eb' },
  periodOption: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 10 },
  periodSelected: { backgroundColor: '#173d35' },
  periodText: { color: '#70817c', fontSize: 13 },
  periodTextSelected: { color: '#fff' },
  summaryCard: { marginTop: 18, padding: 20, borderRadius: 22, backgroundColor: '#fff' },
  summaryLabel: { color: '#70817c', fontSize: 10, letterSpacing: 1 },
  summaryValue: { color: '#173d35', marginTop: 8 },
  summaryHint: { color: '#8a9993', fontSize: 12, marginTop: 2 },
  chartPlaceholder: { height: 122, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 20, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#edf1ed' },
  chartColumn: { flex: 1, height: 112, alignItems: 'center', justifyContent: 'flex-end' },
  chartBar: { width: 16, maxHeight: 86, borderRadius: 6, backgroundColor: '#dce8d7' },
  chartLabel: { color: '#9aa7a1', fontSize: 9, marginTop: 7 },
  chartEmpty: { color: '#9aa7a1', fontSize: 11, alignSelf: 'center', marginBottom: 24 },
  accessCard: { alignItems: 'center', marginTop: 16, padding: 20, borderRadius: 22, backgroundColor: '#edf4e9' },
  accessIcon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 16, backgroundColor: '#dcebd3' },
  accessGlyph: { color: '#173d35', fontSize: 27 },
  accessTitle: { color: '#173d35', marginTop: 12 },
  accessDescription: { color: '#64766e', fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 7 },
  actionButton: { alignSelf: 'stretch', alignItems: 'center', paddingVertical: 13, marginTop: 16, borderRadius: 13, backgroundColor: '#173d35' },
  actionPressed: { opacity: 0.76 },
  actionText: { color: '#fff', fontSize: 13 },
  privacyNote: { color: '#82928a', fontSize: 10, marginTop: 10 },
  accessEnabled: { color: '#4d7650', fontSize: 11, textAlign: 'center', marginTop: 15 },
  appsSection: { marginTop: 26 },
  appsHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 11 },
  appsTitle: { color: '#173d35' },
  appsRange: { color: '#84938c', fontSize: 11 },
  appDetailsHint: { color: '#84938c', fontSize: 10, marginTop: -5, marginBottom: 9 },
  emptyCard: { padding: 17, borderRadius: 16, backgroundColor: '#fff' },
  skeletonRow: { minHeight: 68, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 13, marginBottom: 8, borderRadius: 16, backgroundColor: '#fff' },
  skeletonIcon: { width: 40, height: 40, borderRadius: 13, backgroundColor: '#e8ede8' },
  skeletonCopy: { flex: 1, marginLeft: 11 },
  skeletonName: { width: '62%', height: 13, borderRadius: 7, backgroundColor: '#e8ede8' },
  skeletonSubtitle: { width: '40%', height: 9, marginTop: 7, borderRadius: 5, backgroundColor: '#f0f3f0' },
  skeletonDuration: { width: 38, height: 11, borderRadius: 6, backgroundColor: '#e8ede8' },
  emptyText: { color: '#899891', fontSize: 12, lineHeight: 18, textAlign: 'center' },
  usageRow: { minHeight: 68, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 13, marginBottom: 8, borderRadius: 16, backgroundColor: '#fff' },
  appIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: '#eaf2e3' },
  appGlyph: { color: '#173d35', fontSize: 16 },
  appCopy: { flex: 1, marginLeft: 11 },
  appName: { color: '#173d35', fontSize: 14 },
  appDetail: { color: '#8a9993', fontSize: 11, marginTop: 2 },
  appDuration: { color: '#52635d', fontSize: 12 },
  appChevron: { color: '#9aa7a1', fontSize: 22, marginLeft: 8 },
  sheetClose: { position: 'absolute', top: 14, right: 18, width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  sheetCloseGlyph: { color: '#4c5a54', fontSize: 25, lineHeight: 28 },
  errorIcon: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center', marginTop: 28, borderRadius: 26, backgroundColor: '#f08b25' },
  errorIconGlyph: { color: '#fff', fontSize: 31, fontWeight: '700' },
  sheetTitle: { color: '#173d35', textAlign: 'center', marginTop: 17 },
  sheetDescription: { color: '#70817c', fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 8 },
  sheetButton: { alignSelf: 'stretch', alignItems: 'center', paddingVertical: 13, marginTop: 20, borderRadius: 13, backgroundColor: '#173d35' },
});
