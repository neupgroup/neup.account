import { CollapsibleHeaderScrollView } from '../../components/layout/collapsible-header-scroll-view';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '@neup/components/ui/text';

const apps = [
  { slug: 'recorder', name: 'Recorder', description: 'Capture and revisit audio recordings.', icon: '◉' },
  { slug: 'notes', name: 'Notes', description: 'Keep ideas and notes together.', icon: '▤' },
  { slug: 'messages', name: 'Messages', description: 'Stay in touch with your people.', icon: '✉' },
  { slug: 'tourio', name: 'Tourio', description: 'Discover places and experiences.', icon: '⌖' },
  { slug: 'account', name: 'Account', description: 'Manage your Neup account.', icon: '◉' },
  { slug: 'nia', name: 'Nia', description: 'Your Neup AI assistant.', icon: '✳' },
  { slug: 'estate', name: 'Estate', description: 'Explore property tools and services.', icon: '⌂' },
  { slug: 'finance', name: 'Finance', description: 'Manage your finances with Neup.', icon: '＄' },
  { slug: 'analytics', name: 'Analytics', description: 'Explore insights and analytics from Neup.', icon: '▥' },
  { slug: 'news', name: 'News', description: 'Read the latest news from Neup.', icon: '▤' },
];

// Lists the apps available in the Neup ecosystem.
export default function AppsPage() {
  const router = useRouter();

  return (
    <SafeAreaView edges={[]} style={styles.screen}>
      <CollapsibleHeaderScrollView
        header={(
          <View style={styles.header}>
            <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} hitSlop={10}>
              <Text name="title2" style={styles.backIcon}>‹</Text>
            </Pressable>
            <Text name="title" style={styles.title}>Apps</Text>
          </View>
        )}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Text name="regular" style={styles.subtitle}>Explore apps and services from Neup.</Text>
        <View style={styles.appList}>
          {apps.map((app) => (
            <Pressable
              key={app.slug}
              accessibilityRole="button"
              accessibilityLabel={app.name}
              onPress={() => router.push(`/apps/${app.slug}`)}
              style={({ pressed }) => [styles.appRow, pressed && styles.appPressed]}
            >
              <View style={styles.appIcon}>
                <Text name="regular" style={styles.appGlyph}>{app.icon}</Text>
              </View>
              <View style={styles.appCopy}>
                <Text name="title3" style={styles.appName}>{app.name}</Text>
                <Text name="regular" style={styles.appDescription}>{app.description}</Text>
              </View>
              <Text name="regular" style={styles.chevron}>›</Text>
            </Pressable>
          ))}
        </View>
      </CollapsibleHeaderScrollView>
    </SafeAreaView>
  );
}

// Styles the app directory page.
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  header: { minHeight: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24, gap: 14 },
  backIcon: { color: '#173d35', fontSize: 32, lineHeight: 36 },
  title: { color: '#173d35' },
  content: { paddingHorizontal: 24, paddingTop: 16, paddingBottom: 32 },
  subtitle: { color: '#70817c', fontSize: 14, lineHeight: 20, marginBottom: 20 },
  appList: { gap: 10 },
  appRow: { minHeight: 78, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10, borderRadius: 16, backgroundColor: '#f7f9f7' },
  appPressed: { opacity: 0.72 },
  appIcon: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: '#eaf2e3' },
  appGlyph: { color: '#173d35', fontSize: 23 },
  appCopy: { flex: 1, marginLeft: 12 },
  appName: { color: '#173d35' },
  appDescription: { color: '#70817c', fontSize: 12, lineHeight: 17, marginTop: 3 },
  chevron: { color: '#81918b', fontSize: 28, lineHeight: 30, marginLeft: 8 },
});
