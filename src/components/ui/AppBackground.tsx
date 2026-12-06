import React, { memo } from 'react';
import { StyleSheet, View, Dimensions } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

const { width, height } = Dimensions.get('window');

/**
 * AppBackground per .agents/colours.md:
 * - #080707 as base
 * - #54545b as primary colour of background glow
 * - on center top
 * - no visible corners/outlines
 * - weak, so it's barely visible
 */
export const AppBackground = memo(function AppBackground() {
  return (
    <View
      style={[StyleSheet.absoluteFill, styles.container]}
      pointerEvents="none"
      aria-hidden={true}
    >
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient
            id="bgTopGlow"
            cx="50%"
            cy="0%"
            rx="120%"
            ry="75%"
            fx="50%"
            fy="0%"
          >
            <Stop offset="0%" stopColor="#54545B" stopOpacity="0.08" />
            <Stop offset="50%" stopColor="#54545B" stopOpacity="0.02" />
            <Stop offset="100%" stopColor="#080707" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="#080707" />
        <Rect width="100%" height="100%" fill="url(#bgTopGlow)" />
      </Svg>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#080707',
  },
});
