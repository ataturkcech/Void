import React, { useRef, useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Vibration,
  Platform,
  ViewStyle,
  StyleProp,
  PanResponder,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withRepeat,
  Easing,
  cancelAnimation,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { Trash2, Check } from 'lucide-react-native';

export interface HoldButtonProps {
  children?: React.ReactNode;
  doneLabel?: React.ReactNode;
  icon?: React.ReactNode;
  doneIcon?: React.ReactNode;
  backgroundColor?: string;
  fillColor?: string;
  textColor?: string;
  fillTextColor?: string;
  size?: 'sm' | 'md' | 'lg';
  radius?: number;
  fillDirection?: 'right' | 'up';
  holdTime?: number; // ms
  releaseTime?: number; // ms
  pressScale?: number;
  wave?: boolean;
  waveAmplitude?: number;
  glow?: boolean;
  resetAfter?: number; // ms
  disabled?: boolean;
  onHold?: () => void;
  onTap?: () => void;
  style?: StyleProp<ViewStyle>;
}

/**
 * Builds a 2-period vertical sine-like wave path so translating Y by -height loops seamlessly.
 */
function buildWavePath(amplitude: number, height: number): string {
  const w2 = amplitude * 2;
  const h = height;
  return [
    `M 0 0`,
    `L ${amplitude} 0`,
    `C ${w2} ${h * 0.15}, ${w2} ${h * 0.35}, ${amplitude} ${h * 0.5}`,
    `C 0 ${h * 0.65}, 0 ${h * 0.85}, ${amplitude} ${h}`,
    `C ${w2} ${h * 1.15}, ${w2} ${h * 1.35}, ${amplitude} ${h * 1.5}`,
    `C 0 ${h * 1.65}, 0 ${h * 1.85}, ${amplitude} ${h * 2}`,
    `L 0 ${h * 2}`,
    `Z`,
  ].join(' ');
}

export const HoldButton: React.FC<HoldButtonProps> = ({
  children = 'Hold to delete',
  doneLabel = 'Confirmed',
  icon,
  doneIcon,
  backgroundColor = '#27272a',
  fillColor = '#f43f5e',
  textColor = '#f5f5f5',
  fillTextColor = '#ffffff',
  size = 'md',
  radius = 14,
  fillDirection = 'right',
  holdTime = 3000,
  releaseTime = 200,
  pressScale = 0.97,
  wave = true,
  waveAmplitude = 6,
  glow = true,
  resetAfter = 1200,
  disabled = false,
  onHold,
  onTap,
  style,
}) => {
  const [phase, setPhase] = useState<'idle' | 'holding' | 'done'>('idle');
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const [buttonHeight, setButtonHeight] = useState(48);
  const [buttonWidth, setButtonWidth] = useState(200);

  const progress = useSharedValue(0);
  const scale = useSharedValue(1);
  const waveOffset = useSharedValue(0);

  const propsRef = useRef({
    onHold,
    onTap,
    disabled,
    holdTime,
    releaseTime,
    resetAfter,
    pressScale,
    wave,
    buttonHeight,
  });
  propsRef.current = {
    onHold,
    onTap,
    disabled,
    holdTime,
    releaseTime,
    resetAfter,
    pressScale,
    wave,
    buttonHeight,
  };

  const pressStartRef = useRef(0);
  const isHoldingRef = useRef(false);
  const completeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hapticIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearAllTimers = useCallback(() => {
    if (completeTimerRef.current) clearTimeout(completeTimerRef.current);
    if (hapticIntervalRef.current) clearInterval(hapticIntervalRef.current);
    if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
  }, []);

  useEffect(() => {
    return () => {
      clearAllTimers();
      cancelAnimation(waveOffset);
    };
  }, [clearAllTimers, waveOffset]);

  const handleComplete = useCallback(() => {
    isHoldingRef.current = false;
    clearAllTimers();
    cancelAnimation(waveOffset);
    setPhase('done');

    try {
      Vibration.vibrate(Platform.OS === 'android' ? 35 : 40);
    } catch {}

    propsRef.current.onHold?.();

    const curResetAfter = propsRef.current.resetAfter;
    const curReleaseTime = propsRef.current.releaseTime;
    if (curResetAfter > 0) {
      resetTimerRef.current = setTimeout(() => {
        setPhase('idle');
        progress.value = withTiming(0, {
          duration: curReleaseTime,
          easing: Easing.bezier(0.23, 1, 0.32, 1),
        });
        scale.value = withTiming(1, { duration: curReleaseTime });
      }, curResetAfter);
    }
  }, [clearAllTimers, progress, scale, waveOffset]);

  const startHold = useCallback(() => {
    const {
      disabled: curDisabled,
      pressScale: curPressScale,
      holdTime: curHoldTime,
      wave: curWave,
      buttonHeight: curHeight,
    } = propsRef.current;
    if (curDisabled || phaseRef.current === 'done') return;
    clearAllTimers();
    isHoldingRef.current = true;
    pressStartRef.current = Date.now();
    setPhase('holding');

    try {
      Vibration.vibrate(Platform.OS === 'android' ? 14 : 16);
    } catch {}

    hapticIntervalRef.current = setInterval(() => {
      try {
        Vibration.vibrate(Platform.OS === 'android' ? 8 : 10);
      } catch {}
    }, 260);

    scale.value = withTiming(curPressScale, {
      duration: 160,
      easing: Easing.bezier(0.23, 1, 0.32, 1),
    });

    progress.value = withTiming(1, {
      duration: curHoldTime,
      easing: Easing.linear,
    });

    if (curWave) {
      waveOffset.value = 0;
      waveOffset.value = withRepeat(
        withTiming(-(curHeight || 48), {
          duration: 850,
          easing: Easing.linear,
        }),
        -1,
        false
      );
    }

    completeTimerRef.current = setTimeout(() => {
      if (isHoldingRef.current) {
        handleComplete();
      }
    }, curHoldTime);
  }, [clearAllTimers, scale, progress, waveOffset, handleComplete]);

  const endHold = useCallback(
    (isRelease: boolean) => {
      const { holdTime: curHoldTime, releaseTime: curReleaseTime, onTap: curOnTap } = propsRef.current;
      if (phaseRef.current === 'done') return;
      clearAllTimers();
      const durationHeld = Date.now() - pressStartRef.current;
      isHoldingRef.current = false;

      if (durationHeld >= curHoldTime - 50) {
        handleComplete();
        return;
      }

      setPhase('idle');
      cancelAnimation(progress);
      cancelAnimation(waveOffset);
      progress.value = withTiming(0, {
        duration: curReleaseTime,
        easing: Easing.bezier(0.23, 1, 0.32, 1),
      });
      scale.value = withTiming(1, {
        duration: curReleaseTime,
        easing: Easing.bezier(0.23, 1, 0.32, 1),
      });

      if (isRelease && durationHeld < 250) {
        curOnTap?.();
      }
    },
    [clearAllTimers, handleComplete, progress, scale, waveOffset]
  );

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !propsRef.current.disabled,
      onStartShouldSetPanResponderCapture: () => !propsRef.current.disabled,
      onMoveShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponderCapture: () => false,
      onPanResponderGrant: () => {
        startHold();
      },
      onPanResponderMove: (_, gestureState) => {
        if (Math.abs(gestureState.dx) > 60 || Math.abs(gestureState.dy) > 50) {
          endHold(false);
        }
      },
      onPanResponderRelease: () => {
        endHold(true);
      },
      onPanResponderTerminate: () => {
        endHold(false);
      },
    })
  ).current;

  // Size specifications
  const height = size === 'sm' ? 38 : size === 'lg' ? 56 : 48;
  const paddingH = size === 'sm' ? 14 : size === 'lg' ? 24 : 20;
  const fontSize = size === 'sm' ? 13 : size === 'lg' ? 16 : 15;
  const iconSize = size === 'sm' ? 15 : size === 'lg' ? 19 : 17;

  const wavePath = useMemo(
    () => buildWavePath(waveAmplitude, buttonHeight || height),
    [waveAmplitude, buttonHeight, height]
  );

  const containerAnimatedStyle = useAnimatedStyle(() => {
    return {
      transform: [{ scale: scale.value }],
    };
  });

  const fillAnimatedStyle = useAnimatedStyle(() => {
    const p = Math.max(0, Math.min(1, progress.value));
    if (fillDirection === 'up') {
      return {
        transform: [{ translateY: (1 - p) * (buttonHeight || height) }],
      };
    }
    const extraWave = wave ? waveAmplitude * 2 : 0;
    const w = buttonWidth || 200;
    return {
      transform: [{ translateX: (p - 1) * (w + extraWave) }],
    };
  });

  const waveAnimatedStyle = useAnimatedStyle(() => {
    return {
      transform: [{ translateY: waveOffset.value }],
    };
  });

  const resolvedIcon =
    icon !== undefined ? icon : <Trash2 size={iconSize} color={textColor} strokeWidth={2.2} />;
  const resolvedDoneIcon =
    doneIcon !== undefined ? doneIcon : <Check size={iconSize} color={fillTextColor} strokeWidth={2.5} />;

  const showGlow = glow && (phase === 'holding' || phase === 'done');

  return (
    <Animated.View
      style={[
        styles.wrapper,
        { borderRadius: radius },
        showGlow && {
          shadowColor: fillColor,
          shadowOffset: { width: 0, height: 0 },
          shadowOpacity: 0.6,
          shadowRadius: 16,
          elevation: 8,
        },
        containerAnimatedStyle,
        style,
      ]}
      {...panResponder.panHandlers}
      accessible={true}
      accessibilityRole="button"
      accessibilityLabel={phase === 'done' ? String(doneLabel) : String(children)}
      accessibilityHint={`Press and hold for ${Math.round(holdTime / 1000)} seconds`}
    >
      <View
        style={[
          styles.button,
          {
            height,
            paddingHorizontal: paddingH,
            borderRadius: radius,
            backgroundColor,
          },
        ]}
        onLayout={(e) => {
          const { height: layoutHeight, width: layoutWidth } = e.nativeEvent.layout;
          if (layoutHeight > 0) setButtonHeight(layoutHeight);
          if (layoutWidth > 0) setButtonWidth(layoutWidth);
        }}
        pointerEvents="none"
      >
        {/* Fill Layer */}
        <Animated.View
          style={[
            styles.fillLayer,
            {
              backgroundColor: fillColor,
              borderTopLeftRadius: radius,
              borderBottomLeftRadius: radius,
            },
            fillAnimatedStyle,
          ]}
          pointerEvents="none"
        >
          {wave && fillDirection === 'right' && (
            <Animated.View
              style={[
                styles.waveCrest,
                {
                  left: (buttonWidth || 200) - 1,
                  width: waveAmplitude * 2,
                  height: (buttonHeight || height) * 2,
                },
                waveAnimatedStyle,
              ]}
              pointerEvents="none"
            >
              <Svg
                width={waveAmplitude * 2}
                height={(buttonHeight || height) * 2}
                viewBox={`0 0 ${waveAmplitude * 2} ${(buttonHeight || height) * 2}`}
                pointerEvents="none"
              >
                <Path d={wavePath} fill={fillColor} />
              </Svg>
            </Animated.View>
          )}
        </Animated.View>

        {/* Labels Layer */}
        <View style={styles.labelContainer} pointerEvents="none">
          {phase === 'done' ? (
            <View style={styles.labelRow}>
              {resolvedDoneIcon}
              <Text style={[styles.labelText, { color: fillTextColor, fontSize }]}>
                {doneLabel}
              </Text>
            </View>
          ) : (
            <View style={styles.labelRow}>
              {resolvedIcon}
              <Text style={[styles.labelText, { color: textColor, fontSize }]}>
                {children}
              </Text>
            </View>
          )}
        </View>
      </View>
    </Animated.View>
  );
};

export default HoldButton;

const styles = StyleSheet.create({
  wrapper: {
    overflow: 'visible',
  },
  button: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  fillLayer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    overflow: 'visible',
  },
  waveCrest: {
    position: 'absolute',
    top: 0,
  },
  labelContainer: {
    zIndex: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  labelText: {
    fontFamily: Platform.OS === 'ios' ? 'System' : 'sans-serif',
    fontWeight: '600',
    letterSpacing: -0.2,
    textAlign: 'center',
  },
});
