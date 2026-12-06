import React from 'react';
import { Text, TextProps, StyleSheet } from 'react-native';
import { Design, VoidTypography } from '../theme/voidTheme';

type AmbientTextProps = TextProps & {
  variant?: 'hero' | 'primary' | 'secondary' | 'stat';
  weight?: 'light' | 'regular' | 'medium' | 'semibold' | 'bold';
  tracking?: number;
  glow?: boolean;
};

const fontForWeight = {
  light: Design.fonts.light,
  regular: Design.fonts.regular,
  medium: Design.fonts.medium,
  semibold: Design.fonts.semibold,
  bold: Design.fonts.bold,
} as const;

export function AmbientText({
  variant = 'primary',
  weight = 'light',
  tracking,
  glow = variant === 'hero',
  style,
  children,
  ...rest
}: AmbientTextProps) {
  const resolvedTracking =
    tracking ??
    (variant === 'hero'
      ? VoidTypography.tracking.hero
      : variant === 'stat'
        ? VoidTypography.tracking.stat
        : variant === 'secondary'
          ? VoidTypography.tracking.body
          : VoidTypography.tracking.body);

  return (
    <Text
      {...rest}
      style={[
        styles.base,
        variant === 'hero' && styles.hero,
        variant === 'primary' && styles.primary,
        variant === 'secondary' && styles.secondary,
        variant === 'stat' && styles.stat,
        {
          fontFamily: fontForWeight[weight],
          letterSpacing: resolvedTracking,
        },
        glow && VoidTypography.ambientGlow,
        style,
      ]}
    >
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  base: {
    textAlign: 'center',
  },
  hero: {
    color: Design.colors.text,
  },
  primary: {
    color: Design.colors.text,
  },
  secondary: {
    color: Design.colors.textMuted,
  },
  stat: {
    color: Design.colors.textMuted,
  },
});
