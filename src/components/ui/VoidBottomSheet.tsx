import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  BackHandler,
  Dimensions,
  type GestureResponderHandlers,
  PanResponder,
  type PanResponderGestureState,
  Platform,
  Pressable,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { BlurView } from 'expo-blur';
import { useBlurTargetStore } from '../../store/useBlurTargetStore';
import { useBottomSheetPortalStore } from '../../store/useBottomSheetPortalStore';
import { AppBackground } from './AppBackground';

const INITIAL_SHEET_OFFSET = 640;
const OVERSHOOT_BUFFER = 120;
const MAX_UPWARD_PULL = 80;
const SHEET_RADIUS = 32;

const RELAXED_ENTER_EASE = Easing.bezier(0.22, 1, 0.36, 1);
const RELAXED_EXIT_EASE = Easing.bezier(0.32, 0, 0.67, 0.9);
const BACKDROP_EXIT_EASE = Easing.bezier(0.25, 0.1, 0.25, 1);

const RELAXED_ENTER_SPRING = {
  damping: 26,
  stiffness: 165,
  mass: 1.05,
};

const RELAXED_SNAP_BACK_SPRING = {
  damping: 24,
  stiffness: 160,
  mass: 1.0,
};

export interface VoidBottomSheetHelpers {
  dismiss: (afterDismiss?: () => void) => void;
  dragHandlers: GestureResponderHandlers;
}

export interface VoidBottomSheetProps {
  visible: boolean;
  onClose: () => void;
  useModal?: boolean;
  /** Maximum height of the visible sheet content as a ratio of window height (e.g. 0.85) */
  maxHeightRatio?: number;
  maxWidth?: number;
  sheetStyle?: StyleProp<ViewStyle>;
  overlay?: React.ReactNode;
  children: React.ReactNode | ((helpers: VoidBottomSheetHelpers) => React.ReactNode);
}

/**
 * Root-level portal host rendered as a sibling of RootLayout's BlurTargetView
 * so Android dimezisBlurView can blur all underlying screens in real time.
 */
export function BottomSheetPortalHost() {
  const entries = useBottomSheetPortalStore((s) => s.entries);
  if (entries.length === 0) return null;

  return (
    <View style={styles.portalHost} pointerEvents="box-none">
      {entries.map((entry) => (
        <React.Fragment key={entry.id}>{entry.node}</React.Fragment>
      ))}
    </View>
  );
}

function VoidBottomSheetContent({
  visible,
  onClose,
  maxHeightRatio,
  maxWidth = 440,
  sheetStyle,
  overlay,
  children,
}: Omit<VoidBottomSheetProps, 'useModal'>) {
  const blurTarget = useBlurTargetStore((s) => s.blurTarget);
  const [reduceMotion, setReduceMotion] = useState(false);

  const backdropOpacity = useSharedValue(0);
  const sheetTranslateY = useSharedValue(INITIAL_SHEET_OFFSET);

  const prevVisibleRef = useRef(false);
  const isClosingRef = useRef(false);
  const pendingAfterDismissRef = useRef<(() => void) | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((enabled) => {
        if (mounted) setReduceMotion(!!enabled);
      })
      .catch(() => {});

    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (enabled) => {
      setReduceMotion(!!enabled);
    });

    return () => {
      mounted = false;
      sub?.remove?.();
    };
  }, []);

  const finishDismiss = useCallback(() => {
    isClosingRef.current = false;
    const cb = pendingAfterDismissRef.current;
    pendingAfterDismissRef.current = null;
    if (cb) {
      cb();
    } else {
      onCloseRef.current();
    }
  }, []);

  const dismiss = useCallback(
    (afterDismiss?: () => void, swipeVelocityY?: number) => {
      if (isClosingRef.current) return;
      isClosingRef.current = true;
      pendingAfterDismissRef.current = afterDismiss ?? null;

      cancelAnimation(backdropOpacity);
      cancelAnimation(sheetTranslateY);

      if (reduceMotion) {
        sheetTranslateY.value = 0;
        backdropOpacity.value = withTiming(
          0,
          { duration: 180, easing: BACKDROP_EXIT_EASE },
          (finished) => {
            if (finished) runOnJS(finishDismiss)();
          },
        );
        return;
      }

      const currentY = Math.max(0, sheetTranslateY.value);
      const remaining = Math.max(0, INITIAL_SHEET_OFFSET - currentY);
      const duration =
        swipeVelocityY != null
          ? Math.min(380, Math.max(220, ((remaining / INITIAL_SHEET_OFFSET) * 380) / Math.max(swipeVelocityY, 0.75)))
          : 360;

      backdropOpacity.value = withTiming(0, {
        duration: Math.max(200, duration - 40),
        easing: BACKDROP_EXIT_EASE,
      });

      sheetTranslateY.value = withTiming(
        INITIAL_SHEET_OFFSET,
        {
          duration,
          easing: RELAXED_EXIT_EASE,
        },
        (finished) => {
          if (finished) {
            runOnJS(finishDismiss)();
          }
        },
      );
    },
    [backdropOpacity, finishDismiss, reduceMotion, sheetTranslateY],
  );

  const dismissRef = useRef(dismiss);
  dismissRef.current = dismiss;

  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      dismissRef.current();
      return true;
    });
    return () => sub.remove();
  }, [visible]);

  const snapBack = useCallback(
    (releaseVy: number) => {
      cancelAnimation(backdropOpacity);
      cancelAnimation(sheetTranslateY);

      backdropOpacity.value = withTiming(1, {
        duration: 320,
        easing: RELAXED_ENTER_EASE,
      });

      if (reduceMotion) {
        sheetTranslateY.value = 0;
        return;
      }

      sheetTranslateY.value = withSpring(0, {
        ...RELAXED_SNAP_BACK_SPRING,
        velocity: -releaseVy * 500,
      });
    },
    [backdropOpacity, reduceMotion, sheetTranslateY],
  );

  const snapBackRef = useRef(snapBack);
  snapBackRef.current = snapBack;

  useEffect(() => {
    if (visible && !prevVisibleRef.current) {
      isClosingRef.current = false;
      pendingAfterDismissRef.current = null;
      cancelAnimation(backdropOpacity);
      cancelAnimation(sheetTranslateY);

      backdropOpacity.value = 0;

      if (reduceMotion) {
        sheetTranslateY.value = 0;
        backdropOpacity.value = withTiming(1, {
          duration: 200,
          easing: RELAXED_ENTER_EASE,
        });
      } else {
        sheetTranslateY.value = INITIAL_SHEET_OFFSET;
        backdropOpacity.value = withTiming(1, {
          duration: 420,
          easing: RELAXED_ENTER_EASE,
        });
        sheetTranslateY.value = withSpring(0, RELAXED_ENTER_SPRING);
      }
    } else if (!visible) {
      isClosingRef.current = false;
      pendingAfterDismissRef.current = null;
    }
    prevVisibleRef.current = visible;
  }, [visible, reduceMotion, backdropOpacity, sheetTranslateY]);

  const sheetPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !isClosingRef.current,
      onMoveShouldSetPanResponder: (_, gestureState: PanResponderGestureState) => {
        if (isClosingRef.current) return false;
        if (gestureState.numberActiveTouches !== 1) return false;
        const absDx = Math.abs(gestureState.dx);
        const absDy = Math.abs(gestureState.dy);
        return absDy > 4 && absDx < absDy * 0.9;
      },
      onPanResponderGrant: () => {
        cancelAnimation(sheetTranslateY);
        cancelAnimation(backdropOpacity);
      },
      onPanResponderMove: (_, gestureState: PanResponderGestureState) => {
        if (gestureState.dy >= 0) {
          const dampenedDy =
            gestureState.dy > 240
              ? 240 + (gestureState.dy - 240) * 0.38
              : gestureState.dy;
          sheetTranslateY.value = dampenedDy;
          backdropOpacity.value = Math.max(0.08, 1 - dampenedDy / 420);
        } else {
          const upward = Math.min(
            MAX_UPWARD_PULL,
            Math.pow(Math.abs(gestureState.dy), 0.72) * 2.0,
          );
          sheetTranslateY.value = -upward;
          backdropOpacity.value = 1;
        }
      },
      onPanResponderRelease: (_, gestureState: PanResponderGestureState) => {
        if (gestureState.dy > 110 || gestureState.vy > 0.5) {
          dismissRef.current(undefined, Math.max(gestureState.vy, 0.75));
        } else {
          snapBackRef.current(gestureState.vy);
        }
      },
      onPanResponderTerminate: () => {
        snapBackRef.current(0);
      },
    }),
  ).current;

  const backdropAnimatedStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  const sheetAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: sheetTranslateY.value }],
  }));

  if (!visible) return null;

  const resolvedMaxHeight =
    maxHeightRatio != null
      ? Math.round(Dimensions.get('window').height * maxHeightRatio)
      : undefined;

  const handleClose = () => dismiss();

  return (
    <View style={[StyleSheet.absoluteFill, styles.modalOverlay]}>
      <Animated.View style={[styles.backdrop, backdropAnimatedStyle]}>
        <BlurView
          blurTarget={blurTarget}
          blurMethod={
            Platform.OS === 'android'
              ? blurTarget
                ? 'dimezisBlurView'
                : 'none'
              : undefined
          }
          intensity={18}
          blurReductionFactor={4}
          tint={Platform.OS === 'ios' ? 'systemChromeMaterialDark' : 'dark'}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.backdropScrim} />
        <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />
      </Animated.View>

      <Animated.View style={[styles.sheetOuter, { maxWidth }, sheetAnimatedStyle]}>
        {/* Same #080707 + #54545B top-glow background as detox screen */}
        <AppBackground />

        <View
          style={[
            styles.sheetInner,
            resolvedMaxHeight != null ? { maxHeight: resolvedMaxHeight } : undefined,
            sheetStyle,
          ]}
        >
          <View style={styles.dragHandleTouchZone} {...sheetPanResponder.panHandlers}>
            <View style={styles.dragHandle} />
          </View>

          {typeof children === 'function'
            ? children({
                dismiss: (afterDismiss?: () => void) => dismiss(afterDismiss),
                dragHandlers: sheetPanResponder.panHandlers,
              })
            : children}
        </View>
      </Animated.View>

      {overlay}
    </View>
  );
}

/**
 * Shared glass bottom sheet with navigation-bar ShapeBlur backdrop,
 * relaxed interruptible spring/eased motion, and an off-screen bottom
 * overshoot skirt so upward rubber-band dragging never crops the bottom.
 */
export function VoidBottomSheet({
  useModal = true,
  ...props
}: VoidBottomSheetProps) {
  const portalId = useId();
  const mount = useBottomSheetPortalStore((s) => s.mount);
  const unmount = useBottomSheetPortalStore((s) => s.unmount);

  useEffect(() => {
    if (!useModal) return;
    if (props.visible) {
      mount(portalId, <VoidBottomSheetContent {...props} />);
    } else {
      unmount(portalId);
    }
  });

  useEffect(() => {
    if (!useModal) return;
    return () => unmount(portalId);
  }, [useModal, portalId, unmount]);

  if (!useModal) {
    return <VoidBottomSheetContent {...props} />;
  }

  return null;
}

const styles = StyleSheet.create({
  portalHost: {
    ...StyleSheet.absoluteFill,
    zIndex: 1100,
    elevation: 24,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    backgroundColor: 'transparent',
    zIndex: 1100,
    elevation: 24,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
  },
  backdropScrim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(4, 4, 6, 0.42)',
  },
  sheetOuter: {
    width: '100%',
    backgroundColor: '#080707',
    borderTopLeftRadius: SHEET_RADIUS,
    borderTopRightRadius: SHEET_RADIUS,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: 'rgba(242, 244, 248, 0.055)',
    overflow: 'hidden',
    // Off-screen bottom skirt prevents bottom cropping during upward rubber-band pull
    marginBottom: -OVERSHOOT_BUFFER,
    paddingBottom: OVERSHOOT_BUFFER,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -10 },
    shadowOpacity: 0.4,
    shadowRadius: 24,
    elevation: 16,
  },
  sheetInner: {
    width: '100%',
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
  },
  dragHandleTouchZone: {
    width: '100%',
    alignItems: 'center',
    paddingTop: 12,
    paddingBottom: 10,
  },
  dragHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
  },
});
