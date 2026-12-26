import { useRef, useState, type ReactNode } from 'react';
import { Animated, StyleSheet, View, type StyleProp, type ViewStyle, type ScrollViewProps } from 'react-native';
import { HeaderFloating, HeaderStatic } from '@neup/components/ui/header';

type CollapsibleHeaderScrollViewProps = ScrollViewProps & {
  header: ReactNode;
  floatingHeader?: ReactNode;
  headerStyle?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
};

// Renders a page with an expanded header that collapses into a floating header while scrolling.
export function CollapsibleHeaderScrollView({
  header,
  floatingHeader = header,
  headerStyle,
  children,
  contentContainerStyle,
  ...scrollViewProps
}: CollapsibleHeaderScrollViewProps) {
  const scrollY = useRef(new Animated.Value(0)).current;
  const [headerHeight, setHeaderHeight] = useState(0);
  const handleScroll = Animated.event(
    [{ nativeEvent: { contentOffset: { y: scrollY } } }],
    { useNativeDriver: false },
  );
  const headerScrollDistance = Math.max(headerHeight, 1);
  const headerTranslateY = scrollY.interpolate({
    inputRange: [0, headerScrollDistance],
    outputRange: [0, -headerHeight],
    extrapolate: 'clamp',
  });

  return (
    <View style={styles.container}>
      <Animated.View style={[styles.staticHeader, { transform: [{ translateY: headerTranslateY }] }]}>
        <HeaderStatic style={[styles.staticHeaderContent, headerStyle]} onHeightChange={setHeaderHeight}>{header}</HeaderStatic>
      </Animated.View>
      <Animated.ScrollView
        {...scrollViewProps}
        contentContainerStyle={[styles.scrollContent, { paddingTop: headerHeight }]}
        onScroll={handleScroll}
        scrollEventThrottle={16}
      >
        <View style={contentContainerStyle}>{children}</View>
      </Animated.ScrollView>
      <HeaderFloating scrollY={scrollY} headerHeight={headerHeight}>{floatingHeader}</HeaderFloating>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, overflow: 'hidden' },
  scrollContent: { flexGrow: 1 },
  staticHeader: { position: 'absolute', zIndex: 1, top: 0, left: 0, right: 0 },
  staticHeaderContent: { paddingHorizontal: 0, paddingBottom: 0 },
});
