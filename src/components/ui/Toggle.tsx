import React, { useEffect } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated, {
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

type ToggleProps = {
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
};

const TRACK_WIDTH = 42;
const TRACK_HEIGHT = 22;
const PADDING = 2;
const THUMB_SIZE = TRACK_HEIGHT - PADDING * 2; // 18
const THUMB_SQUISH_WIDTH = 24;
const TRAVEL_DISTANCE = TRACK_WIDTH - PADDING * 2 - THUMB_SIZE; // 20

const TRACK_COLOR = '#262626';
const THUMB_OFF_COLOR = '#A6A1A1';
const THUMB_ON_COLOR = '#FFFFFF';

const SPRING_CONFIG = {
  damping: 18,
  stiffness: 260,
  mass: 0.7,
};

export function Toggle({ value, onValueChange, disabled = false }: ToggleProps) {
  const progress = useSharedValue(value ? 1 : 0);
  const pressed = useSharedValue(0);

  useEffect(() => {
    progress.value = withSpring(value ? 1 : 0, SPRING_CONFIG);
  }, [value, progress]);

  const handlePress = () => {
    if (disabled) return;
    onValueChange(!value);
  };

  const thumbAnimatedStyle = useAnimatedStyle(() => {
    // Stretch into a pill mid-transition and while pressed, settling back to a circle at 0 and 1
    const midFlight = Math.sin(progress.value * Math.PI);
    const stretchFactor = Math.max(midFlight, pressed.value);
    const width = interpolate(stretchFactor, [0, 1], [THUMB_SIZE, THUMB_SQUISH_WIDTH]);

    // Keep the thumb anchored within the track bounds as its width expands
    const maxOffset = TRACK_WIDTH - PADDING * 2 - width;
    const translateX = interpolate(progress.value, [0, 1], [0, maxOffset]);

    const backgroundColor = interpolateColor(
      progress.value,
      [0, 1],
      [THUMB_OFF_COLOR, THUMB_ON_COLOR],
    );

    return {
      width,
      transform: [{ translateX }],
      backgroundColor,
    };
  });

  // Keep travel distance referenced for clarity; maxOffset dynamically accounts for stretched width
  void TRAVEL_DISTANCE;

  return (
    <Pressable
      onPress={handlePress}
      onPressIn={() => {
        if (!disabled) {
          pressed.value = withTiming(1, { duration: 110 });
        }
      }}
      onPressOut={() => {
        pressed.value = withSpring(0, SPRING_CONFIG);
      }}
      disabled={disabled}
      hitSlop={8}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      style={[styles.track, disabled && styles.disabled]}
    >
      <Animated.View style={[styles.thumb, thumbAnimatedStyle]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: {
    width: TRACK_WIDTH,
    height: TRACK_HEIGHT,
    borderRadius: TRACK_HEIGHT / 2,
    backgroundColor: TRACK_COLOR,
    padding: PADDING,
    justifyContent: 'center',
  },
  thumb: {
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.22,
    shadowRadius: 2,
    elevation: 2,
  },
  disabled: {
    opacity: 0.45,
  },
});
