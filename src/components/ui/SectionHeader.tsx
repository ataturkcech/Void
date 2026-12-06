import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Design } from '../../theme/design';
import { VoidIcon } from './VoidIcon';

type SectionHeaderProps = {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  icon?: string;
};

export function SectionHeader({ title, subtitle, action, icon }: SectionHeaderProps) {
  return (
    <View style={styles.container}>
      <View style={styles.textBlock}>
        <View style={styles.titleRow}>
          {icon && (
            <VoidIcon
              name={icon}
              size={15}
              color={Design.colors.textMuted}
              style={styles.icon}
            />
          )}
          <Text style={styles.title}>{title}</Text>
        </View>
        {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
      </View>
      {action && <View>{action}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    paddingHorizontal: 2,
    marginBottom: Design.spacing.md,
    marginTop: Design.spacing.section,
  },
  textBlock: {
    flex: 1,
    gap: 3,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  icon: {
    marginBottom: 1,
  },
  title: {
    color: Design.colors.text,
    fontFamily: Design.fonts.semibold,
    fontSize: 17,
    letterSpacing: -0.2,
  },
  subtitle: {
    color: Design.colors.textMuted,
    fontFamily: Design.fonts.regular,
    fontSize: 12.5,
    lineHeight: 17,
  },
});
