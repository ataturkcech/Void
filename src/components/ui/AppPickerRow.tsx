import React, { memo, useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Image } from 'react-native';
import { Design } from '../../theme/design';
import { APP_CATEGORY_META, getAppCategory, getAppIconSource, type InstalledApp } from '../../types/void';
import { getAppIcon } from '../../services/installedApps';
import { VoidIcon } from './VoidIcon';

const AppIcon = memo(function AppIcon({ icon }: { icon: string }) {
  return (
    <Image
      source={getAppIconSource(icon)}
      style={styles.appIcon}
      resizeMode="cover"
      fadeDuration={0}
    />
  );
});

type AppPickerRowProps = {
  app: InstalledApp;
  selected: boolean;
  onPress: () => void;
};

export const AppPickerRow = memo(function AppPickerRow({
  app,
  selected,
  onPress,
}: AppPickerRowProps) {
  const category = getAppCategory(app);
  const meta = APP_CATEGORY_META[category] ?? APP_CATEGORY_META.other;
  const [resolvedIcon, setResolvedIcon] = useState<string | null>(app.icon || null);

  useEffect(() => {
    let active = true;
    if (app.icon) {
      setResolvedIcon(app.icon);
      return;
    }
    setResolvedIcon(null);
    getAppIcon(app.packageName)
      .then((loaded) => {
        if (active && loaded) {
          setResolvedIcon(loaded);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [app.packageName, app.icon]);

  const hasIcon = !!resolvedIcon && resolvedIcon.length > 0;

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.75}
      style={[styles.row, selected && styles.rowSelected]}
    >
      <View style={styles.iconContainer}>
        {hasIcon ? (
          <AppIcon icon={resolvedIcon!} />
        ) : (
          <View style={[styles.fallbackIconWrap, { backgroundColor: `${meta.color}14` }]}>
            <Text style={[styles.fallbackLetter, { color: meta.color }]}>
              {app.appName.charAt(0).toUpperCase()}
            </Text>
          </View>
        )}
      </View>
      <View style={styles.info}>
        <Text style={styles.appName} numberOfLines={2}>{app.appName}</Text>
        <View style={styles.metaRow}>
          <Text style={styles.categoryLabel}>{meta.label}</Text>
        </View>
      </View>
      <View
        style={[
          styles.checkbox,
          selected && styles.checkboxChecked,
        ]}
      >
        {selected && (
          <VoidIcon name="check" size={13} color={Design.colors.text} strokeWidth={2.6} />
        )}
      </View>
    </TouchableOpacity>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    gap: 14,
    borderRadius: 16,
  },
  pressed: {
    opacity: 0.75,
    backgroundColor: Design.colors.surfaceCard,
  },
  rowSelected: {
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    overflow: 'hidden',
  },
  appIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
  },
  fallbackIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallbackLetter: {
    fontSize: 18,
    fontWeight: '700',
  },
  info: {
    flex: 1,
    gap: 3,
    minWidth: 0,
  },
  appName: {
    color: Design.colors.text,
    fontFamily: Design.fonts.semibold,
    fontSize: 16,
    letterSpacing: -0.1,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  categoryLabel: {
    color: Design.colors.textMuted,
    fontFamily: Design.fonts.medium,
    fontSize: 13,
  },
  dot: {
    color: Design.colors.textSubtle,
    fontSize: 11,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: Design.colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  checkboxChecked: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderColor: Design.colors.text,
  },
});
