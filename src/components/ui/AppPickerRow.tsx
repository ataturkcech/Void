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
  locked?: boolean;
  variant?: 'default' | 'home';
};

export const AppPickerRow = memo(function AppPickerRow({
  app,
  selected,
  onPress,
  locked = false,
  variant = 'default',
}: AppPickerRowProps) {
  const isHomeVariant = variant === 'home';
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
      onPress={locked ? undefined : onPress}
      disabled={locked}
      activeOpacity={locked ? 1 : 0.75}
      style={[
        styles.row,
        isHomeVariant ? styles.rowHome : selected && styles.rowSelected,
      ]}
      accessibilityRole="button"
      accessibilityState={{ selected, disabled: locked }}
    >
      <View style={[styles.iconContainer, isHomeVariant && styles.iconContainerHome]}>
        {hasIcon ? (
          <Image
            source={getAppIconSource(resolvedIcon!)}
            style={isHomeVariant ? styles.appIconHome : styles.appIcon}
            resizeMode="cover"
            fadeDuration={0}
          />
        ) : (
          <View
            style={[
              styles.fallbackIconWrap,
              isHomeVariant ? styles.fallbackIconWrapHome : { backgroundColor: `${meta.color}14` },
            ]}
          >
            <Text
              style={[
                styles.fallbackLetter,
                isHomeVariant ? styles.fallbackLetterHome : { color: meta.color },
              ]}
            >
              {app.appName.charAt(0).toUpperCase()}
            </Text>
          </View>
        )}
      </View>
      <View style={[styles.info, isHomeVariant && styles.infoHome]}>
        <Text
          style={[styles.appName, isHomeVariant && styles.appNameHome]}
          numberOfLines={isHomeVariant ? 1 : 2}
        >
          {app.appName}
        </Text>
        <View style={styles.metaRow}>
          <Text style={[styles.categoryLabel, isHomeVariant && styles.categoryLabelHome]}>
            {selected && locked ? `${meta.label} · Protected` : meta.label}
          </Text>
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
  rowHome: {
    height: 66,
    paddingVertical: 0,
    paddingHorizontal: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.045)',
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
  iconContainerHome: {
    width: 38,
    height: 38,
    borderRadius: 10,
  },
  appIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
  },
  appIconHome: {
    width: 38,
    height: 38,
    borderRadius: 10,
  },
  fallbackIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallbackIconWrapHome: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.055)',
  },
  fallbackLetter: {
    fontSize: 18,
    fontWeight: '700',
  },
  fallbackLetterHome: {
    fontFamily: Design.fonts.semibold,
    fontSize: 16,
    fontWeight: '600',
    color: '#FCFBFD',
  },
  info: {
    flex: 1,
    gap: 3,
    minWidth: 0,
  },
  infoHome: {
    gap: 2,
  },
  appName: {
    color: Design.colors.text,
    fontFamily: Design.fonts.semibold,
    fontSize: 16,
    letterSpacing: -0.1,
  },
  appNameHome: {
    fontFamily: Design.fonts.medium,
    fontSize: 15,
    color: '#FCFBFD',
    letterSpacing: -0.2,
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
  categoryLabelHome: {
    fontFamily: Design.fonts.regular,
    fontSize: 12.5,
    color: '#A6A1A1',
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
