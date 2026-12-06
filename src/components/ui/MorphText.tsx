import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  AccessibilityInfo,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  cancelAnimation,
  Easing,
  runOnJS,
} from 'react-native-reanimated';

export interface MorphTextProps {
  /** Text or number to display and morph on change */
  text?: string | number;
  /** Alternative to text prop */
  children?: string | number;
  /** Text styling applied to every character */
  style?: StyleProp<TextStyle>;
  /** Optional wrapper container style */
  containerStyle?: StyleProp<ViewStyle>;
  /** Transition duration in ms (default 380ms for slow, clean morph) */
  duration?: number;
  /** Animate trailing ellipsis dots (e.g. for loading states) */
  loadingDots?: boolean;
  /** Accessibility label override */
  accessibilityLabel?: string;
}

const MORPH_IN_EASE = Easing.bezier(0.16, 1, 0.3, 1);
const MORPH_OUT_EASE = Easing.bezier(0.25, 0.1, 0.25, 1);

interface MorphCharSlotProps {
  char: string;
  style?: StyleProp<TextStyle>;
  duration: number;
  reduceMotion: boolean;
}

const MorphCharSlot: React.FC<MorphCharSlotProps> = React.memo(
  ({ char, style, duration, reduceMotion }) => {
    const [displayChar, setDisplayChar] = useState(char);
    const [outgoingChar, setOutgoingChar] = useState<string | null>(null);
    const prevCharRef = useRef(char);

    const inOpacity = useSharedValue(1);
    const inScale = useSharedValue(1);
    const inTranslateY = useSharedValue(0);

    const outOpacity = useSharedValue(0);
    const outScale = useSharedValue(1);
    const outTranslateY = useSharedValue(0);

    useEffect(() => {
      if (char === prevCharRef.current) return;

      const oldChar = prevCharRef.current;
      prevCharRef.current = char;

      if (reduceMotion) {
        setOutgoingChar(null);
        setDisplayChar(char);
        inOpacity.value = 1;
        inScale.value = 1;
        inTranslateY.value = 0;
        return;
      }

      const startOutOpacity = Math.max(0.35, inOpacity.value);
      cancelAnimation(inOpacity);
      cancelAnimation(inScale);
      cancelAnimation(inTranslateY);
      cancelAnimation(outOpacity);
      cancelAnimation(outScale);
      cancelAnimation(outTranslateY);

      setOutgoingChar(oldChar);
      setDisplayChar(char);

      const outDuration = Math.round(duration * 0.88);

      // Outgoing glyph dissolves slowly and softly downward
      outOpacity.value = startOutOpacity;
      outScale.value = 1;
      outTranslateY.value = 0;

      outOpacity.value = withTiming(
        0,
        { duration: outDuration, easing: MORPH_OUT_EASE },
        (finished) => {
          if (finished) {
            runOnJS(setOutgoingChar)(null);
          }
        }
      );
      outScale.value = withTiming(0.84, {
        duration: outDuration,
        easing: MORPH_OUT_EASE,
      });
      outTranslateY.value = withTiming(5, {
        duration: outDuration,
        easing: MORPH_OUT_EASE,
      });

      // Incoming glyph enters slowly, cleanly, and settles without rush
      inOpacity.value = 0;
      inScale.value = 0.86;
      inTranslateY.value = -5;

      inOpacity.value = withTiming(1, { duration, easing: MORPH_IN_EASE });
      inScale.value = withTiming(1, { duration, easing: MORPH_IN_EASE });
      inTranslateY.value = withTiming(0, { duration, easing: MORPH_IN_EASE });
    }, [
      char,
      duration,
      reduceMotion,
      inOpacity,
      inScale,
      inTranslateY,
      outOpacity,
      outScale,
      outTranslateY,
    ]);

    const inStyle = useAnimatedStyle(() => ({
      opacity: inOpacity.value,
      transform: [
        { translateY: inTranslateY.value },
        { scale: inScale.value },
      ],
    }));

    const outStyle = useAnimatedStyle(() => ({
      opacity: outOpacity.value,
      transform: [
        { translateY: outTranslateY.value },
        { scale: outScale.value },
      ],
    }));

    return (
      <View style={styles.slot}>
        {outgoingChar !== null && (
          <Animated.Text
            style={[style, styles.outgoingChar, outStyle]}
            pointerEvents="none"
            accessible={false}
          >
            {outgoingChar}
          </Animated.Text>
        )}
        <Animated.Text style={[style, inStyle]} accessible={false}>
          {displayChar}
        </Animated.Text>
      </View>
    );
  }
);

export const MorphText: React.FC<MorphTextProps> = ({
  text,
  children,
  style,
  containerStyle,
  duration = 380,
  loadingDots = false,
  accessibilityLabel,
}) => {
  const raw = text !== undefined ? String(text) : children !== undefined ? String(children) : '';
  const [reduceMotion, setReduceMotion] = useState(false);
  const [dotCount, setDotCount] = useState(1);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((enabled) => {
        if (mounted) setReduceMotion(!!enabled);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!loadingDots || reduceMotion) {
      setDotCount(3);
      return;
    }
    const interval = setInterval(() => {
      setDotCount((prev) => (prev % 3) + 1);
    }, 520);
    return () => clearInterval(interval);
  }, [loadingDots, reduceMotion]);

  const effectiveText = loadingDots
    ? `${raw.replace(/\.+$/, '')}${'.'.repeat(dotCount)}`
    : raw;

  if (reduceMotion) {
    return (
      <View
        style={[styles.row, containerStyle]}
        accessible
        accessibilityLabel={accessibilityLabel ?? effectiveText}
      >
        <Text style={style}>{effectiveText}</Text>
      </View>
    );
  }

  const chars = Array.from(effectiveText);

  return (
    <View
      style={[styles.row, containerStyle]}
      accessible
      accessibilityLabel={accessibilityLabel ?? effectiveText}
    >
      {chars.map((ch, idx) => (
        <MorphCharSlot
          key={`slot-${idx}`}
          char={ch}
          style={style}
          duration={duration}
          reduceMotion={reduceMotion}
        />
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
  },
  slot: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  outgoingChar: {
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
    textShadowColor: 'rgba(252, 251, 253, 0.28)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 6,
  },
});
