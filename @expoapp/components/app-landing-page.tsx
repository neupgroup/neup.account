import { CollapsibleHeaderScrollView } from './layout/collapsible-header-scroll-view';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '@neup/components/ui/text';

type AppLandingPageProps = {
  name: string;
  description: string;
  icon: string;
};

// Renders a consistent introduction page for a Neup app.
export function AppLandingPage({ name, description, icon }: AppLandingPageProps) {
  const router = useRouter();

  return (
    <SafeAreaView edges={[]} style={styles.screen}>
      <CollapsibleHeaderScrollView
        header={(
          <View style={styles.header}>
            <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} hitSlop={10}>
              <Text name="title2" style={styles.backIcon}>‹</Text>
            </Pressable>
            <Text name="title" style={styles.title}>{name}</Text>
          </View>
        )}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.heroIcon}>
          <Text name="regular" style={styles.heroGlyph}>{icon}</Text>
        </View>
        <Text name="pageTitle" style={styles.heroTitle}>{name}</Text>
        <Text name="regular" style={styles.description}>{description}</Text>
        <View style={styles.statusCard}>
          <Text name="title3" style={styles.statusTitle}>Welcome to {name}</Text>
          <Text name="regular" style={styles.statusText}>
            This app page is ready. More features and content will be available here soon.
          </Text>
        </View>
      </CollapsibleHeaderScrollView>
    </SafeAreaView>
  );
}

// Styles Neup app introduction pages.
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  header: { minHeight: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24, gap: 14 },
  backIcon: { color: '#173d35', fontSize: 32, lineHeight: 36 },
  title: { color: '#173d35' },
  content: { flexGrow: 1, alignItems: 'center', paddingHorizontal: 24, paddingTop: 52, paddingBottom: 32 },
  heroIcon: { width: 76, height: 76, alignItems: 'center', justifyContent: 'center', borderRadius: 25, backgroundColor: '#eaf2e3' },
  heroGlyph: { color: '#173d35', fontSize: 36 },
  heroTitle: { color: '#173d35', textAlign: 'center', marginTop: 22 },
  description: { color: '#70817c', fontSize: 15, lineHeight: 22, textAlign: 'center', marginTop: 8 },
  statusCard: { alignSelf: 'stretch', padding: 18, marginTop: 36, borderRadius: 16, backgroundColor: '#f7f9f7' },
  statusTitle: { color: '#173d35' },
  statusText: { color: '#70817c', fontSize: 13, lineHeight: 20, marginTop: 7 },
});
