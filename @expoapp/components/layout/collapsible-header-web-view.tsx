import { useRef, useState, type ReactNode } from 'react';
import { Animated, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { HeaderFloating, HeaderStatic } from '@neup/components/ui/header';
import { WebView, type WebViewProps } from 'react-native-webview';

type CollapsibleHeaderWebViewProps = WebViewProps & {
  header: ReactNode;
  headerStyle?: StyleProp<ViewStyle>;
};

// Renders a WebView with a collapsible native header driven by website scroll events.
export function CollapsibleHeaderWebView({ header, headerStyle, ...webViewProps }: CollapsibleHeaderWebViewProps) {
  const scrollY = useRef(new Animated.Value(0)).current;
  const [headerHeight, setHeaderHeight] = useState(56);

  // Transfers the website's scroll position to the native collapsible header.
  function handleWebViewMessage(event: { nativeEvent: { data: string } }) {
    try {
      const message = JSON.parse(event.nativeEvent.data) as { type?: string; y?: number };
      if (message.type !== 'neup-scroll' || typeof message.y !== 'number') return;
      scrollY.setValue(Math.max(0, message.y));
    } catch {
      // Ignore messages that are not scroll updates.
    }
  }

  const expandedHeight = Math.max(headerHeight, 1);
  const staticHeaderHeight = scrollY.interpolate({
    inputRange: [0, expandedHeight],
    outputRange: [headerHeight, 0],
    extrapolate: 'clamp',
  });
  const staticHeaderTranslateY = scrollY.interpolate({
    inputRange: [0, expandedHeight],
    outputRange: [0, -headerHeight],
    extrapolate: 'clamp',
  });

  return (
    <View style={styles.container}>
      <Animated.View style={[styles.staticHeader, { height: staticHeaderHeight, transform: [{ translateY: staticHeaderTranslateY }] }]}>
        <HeaderStatic style={headerStyle} onHeightChange={setHeaderHeight}>
          {header}
        </HeaderStatic>
      </Animated.View>
      <WebView {...webViewProps} style={[styles.webView, webViewProps.style]} onMessage={handleWebViewMessage} />
      <HeaderFloating scrollY={scrollY} headerHeight={headerHeight}>{header}</HeaderFloating>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, overflow: 'hidden' },
  staticHeader: { overflow: 'hidden' },
  webView: { flex: 1 },
});
