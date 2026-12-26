import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  PanResponder,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

export type BottomSheetProps = {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  dismissOnBackdropPress?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
};

// Shows reusable modal content in a draggable sheet anchored to the screen bottom.
export function BottomSheet({
  visible,
  onClose,
  children,
  dismissOnBackdropPress = true,
  contentStyle,
}: BottomSheetProps) {
  const dragY = useRef(new Animated.Value(0)).current;
  const entranceY = useRef(new Animated.Value(1)).current;
  const [modalVisible, setModalVisible] = useState(visible);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const sheetTranslateY = Animated.add(dragY, entranceY);
  const backdropOpacity = entranceY.interpolate({
    inputRange: [0, 1],
    outputRange: [0.48, 0],
    extrapolate: 'clamp',
  });

  const panResponder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponder: (_event, gesture) => gesture.dy > 4,
    onPanResponderMove: (_event, gesture) => {
      dragY.setValue(Math.max(0, gesture.dy));
      entranceY.setValue(Math.min(1, Math.max(0, gesture.dy / 280)));
    },
    onPanResponderRelease: (_event, gesture) => {
      if (gesture.dy > 110 || gesture.vy > 1.1) {
        Animated.parallel([
          Animated.timing(dragY, {
            toValue: 700,
            duration: 180,
            useNativeDriver: true,
          }),
          Animated.timing(entranceY, {
            toValue: 1,
            duration: 180,
            useNativeDriver: true,
          }),
        ]).start(() => {
          dragY.setValue(0);
          onCloseRef.current();
        });
      } else {
        Animated.parallel([
          Animated.spring(dragY, {
            toValue: 0,
            useNativeDriver: true,
            damping: 22,
            stiffness: 240,
          }),
          Animated.spring(entranceY, {
            toValue: 0,
            useNativeDriver: true,
            damping: 22,
            stiffness: 240,
          }),
        ]).start();
      }
    },
    onPanResponderTerminate: () => {
      Animated.parallel([
        Animated.spring(dragY, { toValue: 0, useNativeDriver: true }),
        Animated.spring(entranceY, { toValue: 0, useNativeDriver: true }),
      ]).start();
    },
  }), [dragY, entranceY]);

  useEffect(() => {
    if (visible) {
      setModalVisible(true);
      dragY.setValue(0);
      entranceY.setValue(1);
      requestAnimationFrame(() => {
        Animated.spring(entranceY, {
          toValue: 0,
          useNativeDriver: true,
          damping: 24,
          stiffness: 190,
          mass: 0.9,
        }).start();
      });
    } else if (modalVisible) {
      Animated.parallel([
        Animated.timing(entranceY, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
        Animated.timing(dragY, {
          toValue: 0,
          duration: 180,
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (finished) setModalVisible(false);
      });
    }
  }, [dragY, entranceY, modalVisible, visible]);

  return (
    <Modal
      animationType="slide"
      transparent
      visible={modalVisible}
      onRequestClose={onCloseRef.current}
      statusBarTranslucent
    >
      <View style={styles.root}>
        <Animated.View
          pointerEvents="none"
          style={[styles.backdrop, { opacity: backdropOpacity }]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close sheet"
          onPress={dismissOnBackdropPress ? onClose : undefined}
          style={styles.backdropPressable}
        />
        <Animated.View style={[styles.sheet, contentStyle, { transform: [{ translateY: sheetTranslateY }] }]}>
          <View style={styles.handleTouchArea} {...panResponder.panHandlers}>
            <View style={styles.handle} />
          </View>
          {children}
        </Animated.View>
      </View>
    </Modal>
  );
}

// Styles the shared modal backdrop, sheet surface, and draggable handle.
const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: '#141e1b' },
  backdropPressable: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  sheet: { maxHeight: '92%', overflow: 'hidden', paddingBottom: 24, borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: '#fff' },
  handleTouchArea: { minHeight: 28, alignItems: 'center', justifyContent: 'center' },
  handle: { width: 38, height: 4, borderRadius: 3, backgroundColor: '#d9e0dc' },
});
