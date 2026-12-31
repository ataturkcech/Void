import React from 'react';
import { View, StyleSheet, StyleProp, ViewStyle, Platform, Image } from 'react-native';
import { BlurView } from 'expo-blur';
import Svg, { Defs, LinearGradient, Stop, Rect } from 'react-native-svg';

const CARD_BLUR_IMAGE = require('../../../assets/card_blur.webp');

interface VoidGlassCardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  borderRadius?: number;
  intensity?: number;
}

export const VoidGlassCard: React.FC<VoidGlassCardProps> = ({
  children,
  style,
  borderRadius = 22,
  intensity = 35,
}) => {
  return (
    <View style={[styles.cardOuter, { borderRadius }, style]}>
      <View style={styles.inner}>{children}</View>
    </View>
  );
};

const styles = StyleSheet.create({
  cardOuter: {
    backgroundColor: '#161616',
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1,
    borderColor: 'rgba(242, 244, 248, 0.045)',
  },
  inner: {
    position: 'relative',
    zIndex: 1,
  },
});

