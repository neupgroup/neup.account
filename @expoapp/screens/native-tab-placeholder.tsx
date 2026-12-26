import { CollapsibleHeaderScrollView } from '../components/layout/collapsible-header-scroll-view';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '@neup/components/ui/text';

// Shows a simple screen title for tabs whose content is not built yet.
export function NativeTabPlaceholder({ title }: { title: string }) {
  return (
    <SafeAreaView style={styles.screen}>
      <CollapsibleHeaderScrollView
        header={<Text name="title">{title}</Text>}
        headerStyle={styles.placeholderHeader}
        contentContainerStyle={styles.content}
      />
    </SafeAreaView>
  );
}

// Provides the reference app's white native screen surface.
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  content: { paddingHorizontal: 24, paddingTop: 24 },
  placeholderHeader: { paddingHorizontal: 24, paddingTop: 24, paddingBottom: 12, backgroundColor: '#fff' },
});
