import React from 'react';
import { View, StyleSheet, ViewProps, Platform, Image } from 'react-native';
import { BlurView } from 'expo-blur';
import { Design } from '../../theme/design';
import Animated, { FadeInDown, Layout } from 'react-native-reanimated';

// Hardware-accelerated soft dark container without blue tints
const CARD_BLUR_IMAGE = require('../../../assets/card_blur.webp');

type GlassCardProps = ViewProps & {
  elevated?: boolean;
  glow?: boolean;
  padded?: boolean;
  animated?: boolean;
  animationDelay?: number;
};

export function GlassCard({
  elevated = false,
  glow = false,
  padded = true,
  animated = false,
  animationDelay = 0,
  style,
  children,
  ...rest
}: GlassCardProps) {
  const content = (
    <View
      {...rest}
      style={[
        styles.card,
        elevated && styles.elevated,
        glow && styles.glow,
        padded && styles.padded,
        style,
      ]}
    >
      <View style={styles.contentWrap}>{children}</View>
    </View>
  );

  if (animated) {
    return (
      <Animated.View
        entering={FadeInDown.duration(240).delay(animationDelay)}
        layout={Layout.duration(200)}
      >
        {content}
      </Animated.View>
    );
  }

  return content;
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#161616',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(242, 244, 248, 0.045)',
    overflow: 'hidden',
    position: 'relative',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 3,
  },
  elevated: {
    backgroundColor: '#1E1E1E',
    borderColor: 'rgba(242, 244, 248, 0.07)',
    ...Design.shadows.card,
  },
  glow: {},
  padded: {
    padding: Design.spacing.lg,
  },
  contentWrap: {
    position: 'relative',
    zIndex: 1,
  },
});
