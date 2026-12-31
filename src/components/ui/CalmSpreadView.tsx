import React, { useEffect } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

const CALM_EASE = Easing.bezier(0.22, 1, 0.36, 1);

const CALM_SPRING = {
  damping: 24,
  stiffness: 190,
  mass: 0.8,
};

type CalmSpreadViewProps = {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
};

export function CalmSpreadView({ children, style }: CalmSpreadViewProps) {
  const opacity = useSharedValue(0);
  const scale = useSharedValue(0.965);

  useEffect(() => {
    opacity.value = withTiming(1, {
      duration: 300,
      easing: CALM_EASE,
    });
    scale.value = withSpring(1, CALM_SPRING);
  }, [opacity, scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View
      renderToHardwareTextureAndroid
      style={[{ flex: 1 }, style, animatedStyle]}
    >
      {children}
    </Animated.View>
  );
}
