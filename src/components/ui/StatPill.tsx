import React from 'react';
import { View, Text, StyleSheet, ViewProps } from 'react-native';
import { Design } from '../../theme/design';
import { VoidIcon } from './VoidIcon';

type StatPillProps = ViewProps & {
  label: string;
  value: string;
  hint?: string;
  accent?: string;
  icon?: string;
};

export function StatPill({
  label,
  value,
  hint,
  accent,
  icon,
  style,
  ...rest
}: StatPillProps) {
  const accentColor = accent ?? Design.colors.text;
  const safeLabel = (label || '').toLocaleUpperCase('en-US').replace(/İ/g, 'I');
  return (
    <View style={[styles.pill, style]} {...rest}>
      <View style={[styles.accent, { backgroundColor: accentColor }]} />
      <View style={styles.content}>
        <View style={styles.labelRow}>
          {icon ? (
            <VoidIcon name={icon} size={13} color={Design.colors.textMuted} />
          ) : null}
          <Text style={styles.label} numberOfLines={2}>{safeLabel}</Text>
        </View>
        <Text style={styles.value}>{value}</Text>
        {hint && <Text style={styles.hint} numberOfLines={2}>{hint}</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: Design.colors.surfaceCard,
    borderRadius: Design.radius.md,
    borderWidth: 1,
    borderColor: Design.colors.border,
    overflow: 'hidden',
    minHeight: 88,
  },
  accent: {
    width: 3,
    flexShrink: 0,
  },
  content: {
    flex: 1,
    paddingVertical: Design.spacing.md,
    paddingHorizontal: Design.spacing.md,
    justifyContent: 'center',
    gap: 3,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  label: {
    color: Design.colors.textMuted,
    fontFamily: Design.fonts.medium,
    fontSize: 11,
    letterSpacing: 0.4,
    flexShrink: 1,
    lineHeight: 15,
  },
  value: {
    color: Design.colors.text,
    fontFamily: Design.fonts.bold,
    fontSize: 24,
    letterSpacing: -0.7,
    marginTop: 1,
  },
  hint: {
    color: Design.colors.textSubtle,
    fontFamily: Design.fonts.regular,
    fontSize: 11,
    lineHeight: 15,
    marginTop: 1,
  },
});
