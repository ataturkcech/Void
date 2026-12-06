import React, { useRef, useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  PanResponder,
  Vibration,
  LayoutChangeEvent,
  ViewStyle,
  StyleProp,
  Platform,
  Dimensions,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  interpolate,
  interpolateColor,
  Extrapolation,
} from 'react-native-reanimated';
import { LucideArrowRight, LucideCheck } from 'lucide-react-native';
import { Design } from '../../theme/voidTheme';

export interface VoidSlideButtonProps {
  label?: string;
  onConfirm: () => void | boolean | Promise<void | boolean>;
  disabled?: boolean;
  hapticEnabled?: boolean;
  style?: StyleProp<ViewStyle>;
  onDisabledPress?: () => void;
  resetOnConfirmFail?: boolean;
}

const TRACK_HEIGHT = 64;
const THUMB_WIDTH = 78;
const THUMB_HEIGHT = 52;
const TRACK_PADDING = 6;
const COMPLETION_THRESHOLD_RATIO = 0.82;

const HEAVY_RETURN_SPRING = {
  damping: 24,
  stiffness: 170,
  mass: 1.35,
};

const HEAVY_LOCK_SPRING = {
  damping: 26,
  stiffness: 210,
  mass: 1.2,
};

export function VoidSlideButton({
  label = 'Slide to continue',
  onConfirm,
  disabled = false,
  hapticEnabled = true,
  style,
  onDisabledPress,
  resetOnConfirmFail = true,
}: VoidSlideButtonProps) {
  const initialWidth = Dimensions.get('window').width - 52;
  const [trackWidth, setTrackWidth] = useState<number>(initialWidth);
  const [isCompleted, setIsCompleted] = useState<boolean>(false);

  const panX = useSharedValue(0);
  const activeProgress = useSharedValue(0);
  const thumbScale = useSharedValue(1);
  const maxSlideSV = useSharedValue(Math.max(1, initialWidth - THUMB_WIDTH - TRACK_PADDING * 2));

  const currentPanRef = useRef<number>(0);
  const isExecutingRef = useRef<boolean>(false);
  const lastMilestoneRef = useRef<number>(0);

  const disabledRef = useRef(disabled);
  disabledRef.current = disabled;

  const onConfirmRef = useRef(onConfirm);
  onConfirmRef.current = onConfirm;

  const hapticEnabledRef = useRef(hapticEnabled);
  hapticEnabledRef.current = hapticEnabled;

  const onDisabledPressRef = useRef(onDisabledPress);
  onDisabledPressRef.current = onDisabledPress;

  const resetOnConfirmFailRef = useRef(resetOnConfirmFail);
  resetOnConfirmFailRef.current = resetOnConfirmFail;

  const maxSlide = Math.max(0, trackWidth - THUMB_WIDTH - TRACK_PADDING * 2);
  const maxSlideRef = useRef(maxSlide);
  maxSlideRef.current = maxSlide;

  useEffect(() => {
    maxSlideSV.value = Math.max(1, maxSlide);
  }, [maxSlide, maxSlideSV]);

  const resetSlider = useCallback(() => {
    isExecutingRef.current = false;
    setIsCompleted(false);
    lastMilestoneRef.current = 0;
    currentPanRef.current = 0;

    panX.value = withSpring(0, HEAVY_RETURN_SPRING);
    activeProgress.value = withTiming(0, { duration: 220 });
    thumbScale.value = withSpring(1, { damping: 20, stiffness: 260 });
  }, [panX, activeProgress, thumbScale]);

  useEffect(() => {
    if (disabled) {
      resetSlider();
    }
  }, [disabled, resetSlider]);

  const handleSuccess = useCallback(
    async (releaseVelocity: number = 0) => {
      if (isExecutingRef.current) return;
      isExecutingRef.current = true;
      setIsCompleted(true);

      if (hapticEnabledRef.current) {
        try {
          if (Platform.OS === 'android') {
            Vibration.vibrate([0, 25, 40, 35]);
          } else {
            Vibration.vibrate(28);
          }
        } catch {}
      }

      const endPos = maxSlideRef.current;
      currentPanRef.current = endPos;
      panX.value = withSpring(endPos, {
        ...HEAVY_LOCK_SPRING,
        velocity: Math.max(0, releaseVelocity * 200),
      });
      thumbScale.value = withSpring(1, { damping: 20, stiffness: 280 });
      activeProgress.value = withTiming(1, { duration: 160 });

      try {
        const result = await Promise.resolve(onConfirmRef.current());
        if (result === false && resetOnConfirmFailRef.current) {
          setTimeout(() => {
            resetSlider();
          }, 340);
        }
      } catch {
        if (resetOnConfirmFailRef.current) {
          setTimeout(() => {
            resetSlider();
          }, 340);
        }
      }
    },
    [resetSlider, panX, thumbScale, activeProgress]
  );

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => {
        if (disabledRef.current) {
          onDisabledPressRef.current?.();
          return false;
        }
        return !isExecutingRef.current;
      },
      onStartShouldSetPanResponderCapture: () => {
        if (disabledRef.current) {
          onDisabledPressRef.current?.();
          return false;
        }
        return !isExecutingRef.current;
      },
      onMoveShouldSetPanResponder: (_, gestureState) => {
        if (disabledRef.current || isExecutingRef.current) return false;
        return Math.abs(gestureState.dx) > 2;
      },
      onMoveShouldSetPanResponderCapture: (_, gestureState) => {
        if (disabledRef.current || isExecutingRef.current) return false;
        return Math.abs(gestureState.dx) > 2;
      },
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: () => {
        if (disabledRef.current || isExecutingRef.current) return;
        lastMilestoneRef.current = 0;

        activeProgress.value = withTiming(1, { duration: 140 });
        thumbScale.value = withSpring(0.96, { damping: 20, stiffness: 320 });

        if (hapticEnabledRef.current) {
          try {
            Vibration.vibrate(22);
          } catch {}
        }
      },
      onPanResponderMove: (_, gestureState) => {
        if (disabledRef.current || isExecutingRef.current) return;
        const max = maxSlideRef.current;
        if (max <= 0) return;

        let nextX = gestureState.dx;
        if (nextX < 0) {
          nextX = nextX * 0.16;
        } else if (nextX > max) {
          const excess = nextX - max;
          nextX = max + Math.pow(excess, 0.48);
        }

        const progress = Math.max(0, Math.min(1, nextX / max));
        if (hapticEnabledRef.current) {
          if (progress >= 0.35 && lastMilestoneRef.current < 1) {
            lastMilestoneRef.current = 1;
            try { Vibration.vibrate(8); } catch {}
          } else if (progress >= 0.7 && lastMilestoneRef.current < 2) {
            lastMilestoneRef.current = 2;
            try { Vibration.vibrate(10); } catch {}
          } else if (progress < 0.25) {
            lastMilestoneRef.current = 0;
          }
        }

        currentPanRef.current = nextX;
        panX.value = nextX;
      },
      onPanResponderRelease: (_, gestureState) => {
        if (disabledRef.current || isExecutingRef.current) return;
        const max = maxSlideRef.current;
        const finalX = currentPanRef.current;
        const threshold = max * COMPLETION_THRESHOLD_RATIO;
        const isFlick = gestureState.vx > 0.5 && finalX >= max * 0.45;

        if ((finalX >= threshold || isFlick) && max > 0) {
          void handleSuccess(gestureState.vx);
        } else {
          lastMilestoneRef.current = 0;
          currentPanRef.current = 0;
          panX.value = withSpring(0, {
            ...HEAVY_RETURN_SPRING,
            velocity: gestureState.vx * 180,
          });
          activeProgress.value = withTiming(0, { duration: 220 });
          thumbScale.value = withSpring(1, { damping: 20, stiffness: 260 });
        }
      },
      onPanResponderTerminate: () => {
        if (isExecutingRef.current) return;
        lastMilestoneRef.current = 0;
        currentPanRef.current = 0;
        panX.value = withSpring(0, HEAVY_RETURN_SPRING);
        activeProgress.value = withTiming(0, { duration: 220 });
        thumbScale.value = withSpring(1, { damping: 20, stiffness: 260 });
      },
    })
  ).current;

  const handleLayout = (e: LayoutChangeEvent) => {
    const width = e.nativeEvent.layout.width;
    if (width > 0 && width !== trackWidth) {
      setTrackWidth(width);
      const nextMax = Math.max(0, width - THUMB_WIDTH - TRACK_PADDING * 2);
      maxSlideRef.current = nextMax;
      maxSlideSV.value = Math.max(1, nextMax);
    }
  };

  const trackAnimatedStyle = useAnimatedStyle(() => {
    const max = maxSlideSV.value;
    const opacity = interpolate(
      panX.value,
      [0, max * 0.35, max * 0.92],
      [1, 0.85, 0.32],
      Extrapolation.CLAMP
    );
    return { opacity };
  });

  const borderAnimatedStyle = useAnimatedStyle(() => {
    const max = maxSlideSV.value;
    const opacity = interpolate(
      panX.value,
      [0, max * 0.25, max * 0.75],
      [1, 0.55, 0],
      Extrapolation.CLAMP
    );
    return { opacity };
  });

  const textAnimatedStyle = useAnimatedStyle(() => {
    const max = maxSlideSV.value;
    const opacity = interpolate(
      panX.value,
      [0, max * 0.2, max * 0.62],
      [1, 0.72, 0],
      Extrapolation.CLAMP
    );
    const translateX = interpolate(
      panX.value,
      [0, max * 0.62],
      [0, 14],
      Extrapolation.CLAMP
    );
    return {
      opacity,
      transform: [{ translateX }],
    };
  });

  const thumbContainerAnimatedStyle = useAnimatedStyle(() => {
    return {
      transform: [{ translateX: panX.value }, { scale: thumbScale.value }],
    };
  });

  const thumbBodyAnimatedStyle = useAnimatedStyle(() => {
    const backgroundColor = interpolateColor(
      activeProgress.value,
      [0, 1],
      ['#E6E4EA', '#FCFBFD']
    );
    return { backgroundColor };
  });

  return (
    <View
      collapsable={false}
      {...panResponder.panHandlers}
      onLayout={handleLayout}
      style={[styles.wrapper, disabled && styles.wrapperDisabled, style]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
    >
      <Animated.View style={[styles.track, trackAnimatedStyle]} pointerEvents="none">
        <Animated.View style={[styles.borderOverlay, borderAnimatedStyle]} pointerEvents="none" />

        {/* Center label */}
        <Animated.View style={[styles.textContainer, textAnimatedStyle]} pointerEvents="none">
          <Text
            numberOfLines={1}
            ellipsizeMode="clip"
            style={[styles.labelText, disabled && styles.labelTextDisabled]}
          >
            {label}
          </Text>
        </Animated.View>
      </Animated.View>

      {/* Draggable luminous capsule thumb */}
      <Animated.View
        style={[styles.thumbContainer, thumbContainerAnimatedStyle]}
        pointerEvents="none"
      >
        <Animated.View
          style={[
            styles.thumbBody,
            thumbBodyAnimatedStyle,
            disabled && styles.thumbDisabled,
          ]}
        >
          {isCompleted ? (
            <LucideCheck size={20} color="#080707" strokeWidth={2.8} />
          ) : (
            <LucideArrowRight size={21} color={disabled ? '#7A767A' : '#080707'} strokeWidth={2.4} />
          )}
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    height: TRACK_HEIGHT,
    width: '100%',
    borderRadius: TRACK_HEIGHT / 2,
    backgroundColor: 'rgba(8, 7, 7, 0.01)',
    justifyContent: 'center',
    position: 'relative',
  },
  wrapperDisabled: {
    opacity: 0.72,
  },
  track: {
    height: TRACK_HEIGHT,
    borderRadius: TRACK_HEIGHT / 2,
    backgroundColor: '#131214',
    justifyContent: 'center',
    position: 'relative',
    overflow: 'hidden',
    width: '100%',
  },
  borderOverlay: {
    ...StyleSheet.absoluteFill,
    borderRadius: TRACK_HEIGHT / 2,
    borderWidth: 1,
    borderColor: 'rgba(252, 251, 253, 0.10)',
  },
  textContainer: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
    paddingLeft: THUMB_WIDTH + 10,
    paddingRight: 18,
    zIndex: 1,
  },
  labelText: {
    color: '#A6A1A1',
    fontFamily: Design.fonts.medium,
    fontSize: 15,
    letterSpacing: -0.2,
    textAlign: 'center',
  },
  labelTextDisabled: {
    color: '#8E898D',
  },
  thumbContainer: {
    position: 'absolute',
    left: TRACK_PADDING,
    width: THUMB_WIDTH,
    height: THUMB_HEIGHT,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 3,
  },
  thumbBody: {
    width: THUMB_WIDTH,
    height: THUMB_HEIGHT,
    borderRadius: THUMB_HEIGHT / 2,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#FCFBFD',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 6,
  },
  thumbDisabled: {
    backgroundColor: '#2A292E',
    shadowOpacity: 0,
    elevation: 0,
  },
});
