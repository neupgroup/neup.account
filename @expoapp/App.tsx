import { StatusBar } from 'expo-status-bar';
import { CollapsibleHeaderScrollView } from './components/layout/collapsible-header-scroll-view';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Input } from '@neup/components/ui/input';
import { Text } from '@neup/components/ui/text';

const APP_LOGO = require('@base/images/icon.png');

// Renders the native welcome and search screen.
export default function App() {
  const router = useRouter();

  return (
    <SafeAreaView edges={[]} style={styles.screen}>
      <StatusBar style="dark" />
      <CollapsibleHeaderScrollView
        header={(
        <View>
          <View style={styles.brandRow}>
            <Image
              accessibilityLabel="Neup app logo"
              source={APP_LOGO}
              style={styles.logo}
            />
            <Text name="title" style={styles.greeting}>Hello Alex!</Text>
          </View>
          <Text name="regular" style={styles.welcomeDescription}>Everything you need, all in one place.</Text>
        </View>
        )}
        floatingHeader={(
          <View style={styles.floatingBrand}>
            <Image accessibilityLabel="Neup app logo" source={APP_LOGO} style={styles.floatingLogo} />
            <Text name="title2" style={styles.floatingGreetingText}>NeupApp</Text>
          </View>
        )}
        headerStyle={styles.homeHeader}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        contentInsetAdjustmentBehavior="never"
      >

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open search"
          onPress={() => router.push('/search')}
        >
          <Input
            style={styles.searchBar}
            preIcon={<Text name="regular" style={styles.searchIcon}>⌕</Text>}
            postIcon={<Text name="regular" style={styles.voiceIcon}>◖</Text>}
            accessibilityLabel="Search"
            placeholder="Search anything"
            placeholderTextColor="#80868b"
            editable={false}
            pointerEvents="none"
            returnKeyType="search"
          />
        </Pressable>

        <View style={styles.weatherCard} accessibilityLabel="Weather widget">
          <View style={styles.weatherHeader}>
            <Text name="homeKicker" style={styles.weatherEyebrow}>WEATHER</Text>
            <View style={styles.weatherIconWrap}>
              <Text name="regular" style={styles.weatherIcon}>☀</Text>
              <View style={styles.weatherCloud} />
            </View>
          </View>
          <Text name="title2" style={styles.weatherTitle}>Add your location</Text>
          <Text name="regular" style={styles.weatherDescription}>
            See local conditions and today’s forecast here.
          </Text>
        </View>

        <View style={styles.continueSection}>
          <Text name="title3" style={styles.continueTitle}>Continue with:</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.appCarousel}
          >
            <QuickAppTile
              label="Recorder"
              icon="◉"
              tint="#fce8e6"
              color="#c45146"
              onPress={() => router.push('/apps/recorder')}
            />
            <QuickAppTile
              label="Notes"
              icon="▤"
              tint="#fff4d6"
              color="#a87513"
              onPress={() => router.push('/apps/notes')}
            />
            <QuickAppTile
              label="Messages"
              icon="✉"
              tint="#e8f0fe"
              color="#4285f4"
              onPress={() => router.push('/apps/messages')}
            />
            <QuickAppTile
              label="Tourio"
              icon="⌖"
              tint="#e6f4ea"
              color="#368255"
              onPress={() => router.push('/apps/tourio')}
            />
            <QuickAppTile
              label="Account"
              icon="◉"
              tint="#f3e8fd"
              color="#8651a8"
              onPress={() => router.push('/apps/account')}
            />
            <QuickAppTile
              label="Nia"
              icon="✳"
              tint="#e8f5f3"
              color="#258879"
              onPress={() => router.push('/apps/nia')}
            />
            <QuickAppTile
              label="Estate"
              icon="⌂"
              tint="#fef0e2"
              color="#bb6f27"
              onPress={() => router.push('/apps/estate')}
            />
            <QuickAppTile
              label="Finance"
              icon="＄"
              tint="#eaf2e3"
              color="#173d35"
              onPress={() => router.push('/apps/finance')}
            />
            <QuickAppTile
              label="Analytics"
              icon="▥"
              tint="#e8f0fe"
              color="#4285f4"
              onPress={() => router.push('/apps/analytics')}
            />
            <QuickAppTile
              label="News"
              icon="▤"
              tint="#fff4d6"
              color="#a87513"
              onPress={() => router.push('/apps/news')}
            />
          </ScrollView>
        </View>
      </CollapsibleHeaderScrollView>

    </SafeAreaView>
  );
}

// Renders a padded app icon and its label in the horizontal carousel.
function QuickAppTile({
  label,
  icon,
  tint,
  color,
  onPress,
}: {
  label: string;
  icon: string;
  tint: string;
  color: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.appTile, pressed && styles.appTilePressed]}
    >
      <View style={[styles.appIconTile, { backgroundColor: tint }]}>
        <Text name="title2" style={[styles.appIconGlyph, { color }]}>{icon}</Text>
      </View>
      <Text name="regular" style={styles.appLabel}>{label}</Text>
    </Pressable>
  );
}

// Defines a bright, spacious Google-inspired visual style.
const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  content: {
    paddingHorizontal: 24,
    paddingBottom: 24,
  },
  homeHeader: { paddingHorizontal: 24, paddingTop: 56, paddingBottom: 4, backgroundColor: '#fff' },
  floatingBrand: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 9 },
  floatingGreetingText: { color: '#202124', fontSize: 20 },
  logo: { width: 36, height: 36, borderRadius: 9 },
  floatingLogo: { width: 32, height: 32, borderRadius: 8 },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  greeting: { color: '#202124' },
  welcomeDescription: { color: '#70817c', marginTop: 5 },
  searchBar: {
    minHeight: 56,
    borderRadius: 28,
    borderColor: '#dfe1e5',
    paddingHorizontal: 18,
    shadowColor: '#202124',
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  searchIcon: { color: '#5f6368', fontSize: 25, lineHeight: 32 },
  voiceIcon: { color: '#4285f4', fontSize: 23 },
  weatherCard: {
    marginTop: 24,
    minHeight: 156,
    borderRadius: 24,
    paddingHorizontal: 20,
    paddingVertical: 18,
    backgroundColor: '#eef5fb',
    overflow: 'hidden',
  },
  weatherHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  weatherEyebrow: { color: '#557d8c', letterSpacing: 1.2 },
  weatherIconWrap: {
    width: 48,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weatherIcon: { color: '#f4b740', fontSize: 30, lineHeight: 36 },
  weatherCloud: {
    position: 'absolute',
    bottom: 3,
    right: 1,
    width: 24,
    height: 11,
    borderRadius: 8,
    backgroundColor: '#a6c8d9',
  },
  weatherTitle: { color: '#23434f', fontSize: 18, lineHeight: 24 },
  weatherDescription: {
    marginTop: 4,
    color: '#6d8791',
    fontSize: 13,
    lineHeight: 19,
  },
  continueSection: { marginTop: 28 },
  continueTitle: { color: '#173d35', fontSize: 17, marginBottom: 16 },
  appCarousel: { gap: 18, paddingRight: 24, paddingBottom: 8 },
  appTile: { width: 72, alignItems: 'center', gap: 8 },
  appTilePressed: { opacity: 0.7, transform: [{ scale: 0.96 }] },
  appIconTile: {
    width: 64,
    height: 64,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 14,
  },
  appIconGlyph: { fontSize: 31, lineHeight: 38 },
  appLabel: { color: '#52635d', fontSize: 12, lineHeight: 16, textAlign: 'center' },
});
