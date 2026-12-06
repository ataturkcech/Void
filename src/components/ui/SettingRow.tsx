import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Design } from '../../theme/design';
import { VoidIcon } from './VoidIcon';

type SettingRowProps = {
  label: string;
  description?: string;
  value?: string;
  right?: React.ReactNode;
  onPress?: () => void;
  chevron?: boolean;
  icon?: string;
  iconElement?: React.ReactNode;
  danger?: boolean;
  last?: boolean;
};

export function SettingRow({
  label,
  description,
  value,
  right,
  onPress,
  chevron = false,
  icon,
  iconElement,
  danger = false,
  last = false,
}: SettingRowProps) {
  const content = (
    <View style={[styles.row, last && styles.last]}>
      {(icon || iconElement) && (
        <View style={[
          styles.iconContainer,
          danger && { backgroundColor: `${Design.colors.danger}14` },
        ]}>
          {iconElement ?? (
            <VoidIcon
              name={icon!}
              size={16}
              color={danger ? Design.colors.danger : Design.colors.text}
            />
          )}
        </View>
      )}
      <View style={styles.textContainer}>
        <Text style={[styles.label, danger && styles.labelDanger]} numberOfLines={2}>
          {label}
        </Text>
        {description && <Text style={styles.description}>{description}</Text>}
      </View>
      <View style={styles.rightContainer}>
        {value && (
          <Text style={[styles.value, danger && styles.valueDanger]} numberOfLines={2}>
            {value}
          </Text>
        )}
        {right}
        {chevron && !right && (
          <VoidIcon
            name="chevron-right"
            size={17}
            color={danger ? Design.colors.danger : Design.colors.textSubtle}
          />
        )}
      </View>
    </View>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [pressed && styles.pressed]}
        android_ripple={{ color: 'rgba(255,255,255,0.04)' }}
      >
        {content}
      </Pressable>
    );
  }

  return content;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: Design.spacing.xl,
    gap: Design.spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Design.colors.border,
    minHeight: 64,
  },
  last: {
    borderBottomWidth: 0,
  },
  pressed: {
    opacity: 0.7,
    backgroundColor: 'rgba(255,255,255,0.02)',
  },
  iconContainer: {
    width: 34,
    height: 34,
    borderRadius: Design.radius.sm,
    backgroundColor: Design.colors.glassStrong,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  textContainer: {
    flex: 1,
    gap: 3,
    minWidth: 0,
    justifyContent: 'center',
    paddingVertical: 2,
  },
  label: {
    color: Design.colors.text,
    fontFamily: Design.fonts.medium,
    fontSize: 15,
    letterSpacing: -0.1,
    lineHeight: 20,
  },
  labelDanger: {
    color: Design.colors.danger,
  },
  description: {
    color: Design.colors.textMuted,
    fontFamily: Design.fonts.regular,
    fontSize: 12,
    lineHeight: 17,
  },
  rightContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
    maxWidth: '50%',
    justifyContent: 'flex-end',
  },
  value: {
    color: Design.colors.textMuted,
    fontFamily: Design.fonts.medium,
    fontSize: 14,
    textAlign: 'right',
    flexShrink: 1,
    lineHeight: 18,
  },
  valueDanger: {
    color: Design.colors.danger,
  },
});
