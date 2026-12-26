import { CollapsibleHeaderScrollView } from '../components/layout/collapsible-header-scroll-view';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Input } from '@neup/components/ui/input';
import { Text } from '@neup/components/ui/text';

// Renders the native search page at /search.
export default function SearchPage() {
  const router = useRouter();
  const [query, setQuery] = useState('');

  return (
    <SafeAreaView edges={[]} style={styles.screen}>
      <StatusBar style="dark" />
      <CollapsibleHeaderScrollView
        header={(
          <View style={styles.searchHeader}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go back"
              onPress={() => router.back()}
              hitSlop={10}
              style={styles.backButton}
            >
              <Text name="title2" style={styles.backIcon}>‹</Text>
            </Pressable>
            <Input
              autoFocus
              accessibilityLabel="Search"
              placeholder="Search anything"
              placeholderTextColor="#80868b"
              value={query}
              onChangeText={setQuery}
              returnKeyType="search"
              preIcon={<Text name="regular" style={styles.searchIcon}>⌕</Text>}
              style={styles.searchInput}
            />
          </View>
        )}
        headerStyle={styles.searchHeaderContainer}
      />
    </SafeAreaView>
  );
}

// Defines the search page's native layout and Google-inspired search field.
const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  searchHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  searchHeaderContainer: { paddingTop: 72, paddingHorizontal: 0, paddingBottom: 8 },
  backButton: {
    width: 32,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backIcon: { color: '#5f6368', fontSize: 34, lineHeight: 38 },
  searchInput: {
    flex: 1,
    minHeight: 52,
    borderRadius: 26,
    borderColor: '#dfe1e5',
    paddingHorizontal: 14,
  },
  searchIcon: { color: '#5f6368', fontSize: 24, lineHeight: 30 },
});
