import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { ShouldStartLoadRequest } from 'react-native-webview';
import { Text } from '@neup/components/ui/text';
import { CollapsibleHeaderWebView } from '../../components/layout/collapsible-header-web-view';
import { addEmbeddedMode, EMBEDDED_LINK_SCRIPT } from '../../components/apps/embedded-navigation';

const ANALYTICS_URL = 'https://neupgroup.com/analytics?embedded=true';

// Shows the Neup Analytics website inside the app.
export default function AnalyticsPage() {
  const router = useRouter();
  const [pendingExternalUrl, setPendingExternalUrl] = useState<string | null>(null);
  const [webViewUrl, setWebViewUrl] = useState(ANALYTICS_URL);

  // Keeps NeupGroup pages in the embedded browser and asks before leaving it.
  function handleNavigationRequest(request: ShouldStartLoadRequest) {
    const embeddedUrl = addEmbeddedMode(request.url);
    if (embeddedUrl) {
      if (embeddedUrl === request.url) return true;
      setWebViewUrl(embeddedUrl);
      return false;
    }
    setPendingExternalUrl(request.url);
    return false;
  }

  // Routes links opened in a new browser window through the same app policy.
  function handleOpenWindow(event: { nativeEvent: { targetUrl: string } }) {
    const targetUrl = event.nativeEvent.targetUrl;
    const embeddedUrl = addEmbeddedMode(targetUrl);
    if (embeddedUrl) {
      setWebViewUrl(embeddedUrl);
      return;
    }
    setPendingExternalUrl(targetUrl);
  }

  // Opens the previously blocked link after the user accepts the warning.
  async function continueToExternalLink() {
    if (!pendingExternalUrl) return;
    const url = pendingExternalUrl;
    setPendingExternalUrl(null);
    try {
      await Linking.openURL(url);
    } catch {
      // Leave the Analytics page open if the device cannot handle the link.
    }
  }

  return (
    <SafeAreaView edges={[]} style={styles.screen}>
      <CollapsibleHeaderWebView
        header={(
          <View style={styles.header}>
            <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} hitSlop={10}>
              <Text name="title2" style={styles.backIcon}>‹</Text>
            </Pressable>
            <Text name="title" style={styles.title}>Analytics</Text>
          </View>
        )}
        headerStyle={styles.collapsibleHeader}
        source={{ uri: webViewUrl }}
        style={styles.webView}
        onShouldStartLoadWithRequest={handleNavigationRequest}
        onOpenWindow={handleOpenWindow}
        injectedJavaScriptBeforeContentLoaded={EMBEDDED_LINK_SCRIPT}
        injectedJavaScript={EMBEDDED_LINK_SCRIPT}
      />
      {pendingExternalUrl && (
        <View style={styles.popoverBackdrop}>
          <View accessibilityRole="alert" style={styles.popover}>
            <View style={styles.analyticsApp}>
              <View style={styles.analyticsIcon}>
                <Text name="regular" style={styles.analyticsGlyph}>▥</Text>
              </View>
              <Text name="title3" style={styles.analyticsName}>Analytics</Text>
            </View>
            <Text name="title3" style={styles.warningTitle}>You are going outside the application.</Text>
            <Text name="regular" style={styles.warningText}>Please be cautious when opening the link.</Text>
            <View style={styles.popoverActions}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setPendingExternalUrl(null)}
                style={({ pressed }) => [styles.actionButton, styles.cancelButton, pressed && styles.pressed]}
              >
                <Text name="regular" style={styles.cancelLabel}>Stay in app</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={continueToExternalLink}
                style={({ pressed }) => [styles.actionButton, styles.continueButton, pressed && styles.pressed]}
              >
                <Text name="regular" style={styles.continueLabel}>Continue</Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

// Defines the Analytics screen layout.
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  header: { minHeight: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24, gap: 14 },
  collapsibleHeader: { paddingTop: 72, paddingHorizontal: 0, paddingBottom: 0 },
  backIcon: { color: '#173d35', fontSize: 32, lineHeight: 36 },
  title: { color: '#173d35' },
  webView: { flex: 1 },
  popoverBackdrop: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: 'rgba(15, 28, 24, 0.38)',
  },
  popover: {
    width: '100%',
    maxWidth: 360,
    padding: 20,
    borderRadius: 18,
    backgroundColor: '#fff',
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  analyticsApp: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 18 },
  analyticsIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: '#eaf2e3' },
  analyticsGlyph: { color: '#173d35', fontSize: 24 },
  analyticsName: { color: '#173d35' },
  warningTitle: { color: '#173d35' },
  warningText: { color: '#70817c', fontSize: 14, lineHeight: 20, marginTop: 8 },
  popoverActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 22 },
  actionButton: { minHeight: 42, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 16, borderRadius: 12 },
  cancelButton: { backgroundColor: '#f0f3f0' },
  continueButton: { backgroundColor: '#173d35' },
  cancelLabel: { color: '#173d35' },
  continueLabel: { color: '#fff' },
  pressed: { opacity: 0.72 },
});
