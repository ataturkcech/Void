import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image } from 'react-native';
import Svg, { Rect, Circle, Path } from 'react-native-svg';
import { getAppIconSource } from '../../types/void';
import { getAppIcon } from '../../services/installedApps';
import { Design } from '../../theme/design';

export interface ProtectedAppRowProps {
  appName: string;
  packageName?: string;
  icon?: string | null;
  passesRemaining?: number;
  durationMinutes?: number;
  onPress: () => void;
}

export const ProtectedAppRow: React.FC<ProtectedAppRowProps> = ({
  appName,
  packageName = '',
  icon,
  passesRemaining,
  durationMinutes,
  onPress,
}) => {
  const [resolvedIcon, setResolvedIcon] = useState<string | null>(icon || null);

  useEffect(() => {
    let active = true;
    if (icon) {
      setResolvedIcon(icon);
      return;
    }
    setResolvedIcon(null);
    if (packageName) {
      getAppIcon(packageName)
        .then((loaded) => {
          if (active && loaded) {
            setResolvedIcon(loaded);
          }
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [packageName, icon]);

  const iconSource = resolvedIcon ? getAppIconSource(resolvedIcon) : undefined;

  const renderIcon = () => {
    if (iconSource) {
      return (
        <Image
          source={iconSource}
          style={styles.appIcon}
          fadeDuration={0}
        />
      );
    }

    const lower = (packageName + ' ' + appName).toLowerCase();

    // Instagram style icon
    if (lower.includes('instagram')) {
      return (
        <Svg width="36" height="36" viewBox="0 0 36 36" fill="none">
          <Rect
            x="3"
            y="3"
            width="30"
            height="30"
            rx="9"
            stroke="#A6A1A1"
            strokeWidth="2.2"
          />
          <Circle
            cx="18"
            cy="18"
            r="7"
            stroke="#A6A1A1"
            strokeWidth="2.2"
          />
          <Circle
            cx="25.5"
            cy="10.5"
            r="1.5"
            fill="#A6A1A1"
          />
        </Svg>
      );
    }

    // TikTok style musical note icon
    if (lower.includes('tiktok') || lower.includes('musically')) {
      return (
        <Svg width="36" height="36" viewBox="0 0 36 36" fill="none">
          <Rect
            x="3"
            y="3"
            width="30"
            height="30"
            rx="9"
            fill="#161616"
            stroke="rgba(242, 244, 248, 0.12)"
            strokeWidth="1.5"
          />
          <Path
            d="M20 10v10.5a3.5 3.5 0 1 1-3.5-3.5c.5 0 1 .1 1.5.3V10h4a5 5 0 0 0 4 4v-2.5a3 3 0 0 1-3-3h-3z"
            stroke="#D0D4DC"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );
    }

    // Twitter / X icon
    if (lower.includes('twitter') || lower === 'x') {
      return (
        <Svg width="36" height="36" viewBox="0 0 36 36" fill="none">
          <Rect
            x="3"
            y="3"
            width="30"
            height="30"
            rx="9"
            fill="#161616"
            stroke="rgba(242, 244, 248, 0.12)"
            strokeWidth="1.5"
          />
          <Path
            d="M11 11l14 14M25 11L11 25"
            stroke="#D0D4DC"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </Svg>
      );
    }

    // YouTube icon
    if (lower.includes('youtube')) {
      return (
        <Svg width="36" height="36" viewBox="0 0 36 36" fill="none">
          <Rect
            x="4"
            y="7"
            width="28"
            height="22"
            rx="7"
            stroke="#A6A1A1"
            strokeWidth="2.2"
          />
          <Path
            d="M15 13l8 5-8 5V13z"
            fill="#A6A1A1"
          />
        </Svg>
      );
    }

    // Spotify icon
    if (lower.includes('spotify')) {
      return (
        <Svg width="36" height="36" viewBox="0 0 36 36" fill="none">
          <Circle
            cx="18"
            cy="18"
            r="14"
            stroke="#A6A1A1"
            strokeWidth="2.2"
          />
          <Path
            d="M10 14c4.5-1 11.5-.5 16 2M11.5 18c3.5-.8 9.5-.4 13 1.6M13 22c2.8-.6 7.5-.3 10 1.2"
            stroke="#A6A1A1"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </Svg>
      );
    }

    // Telegram icon
    if (lower.includes('telegram')) {
      return (
        <Svg width="36" height="36" viewBox="0 0 36 36" fill="none">
          <Circle
            cx="18"
            cy="18"
            r="14"
            stroke="#A6A1A1"
            strokeWidth="2.2"
          />
          <Path
            d="M10 18l16-6-4 15-5-4-3 3-1-5z"
            stroke="#A6A1A1"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );
    }

    // Reddit icon
    if (lower.includes('reddit')) {
      return (
        <Svg width="36" height="36" viewBox="0 0 36 36" fill="none">
          <Circle
            cx="18"
            cy="19"
            r="11"
            stroke="#A6A1A1"
            strokeWidth="2.2"
          />
          <Circle cx="14" cy="18" r="1.5" fill="#A6A1A1" />
          <Circle cx="22" cy="18" r="1.5" fill="#A6A1A1" />
          <Path
            d="M15 22c1 1 5 1 6 0"
            stroke="#A6A1A1"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <Path
            d="M18 8l2 5"
            stroke="#A6A1A1"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <Circle cx="21" cy="7" r="1.5" fill="#A6A1A1" />
        </Svg>
      );
    }

    // Generic stylish initial glyph in rounded squircle
    const initial = (appName.charAt(0) || 'A').toUpperCase();
    return (
      <View style={styles.fallbackIconBox}>
        <Text style={styles.fallbackLetter}>{initial}</Text>
      </View>
    );
  };

  const statusText =
    typeof passesRemaining === 'number'
      ? `${passesRemaining} ${passesRemaining === 1 ? 'pass' : 'passes'} left${
          typeof durationMinutes === 'number' ? ` · ${durationMinutes}m` : ''
        }`
      : 'Shield active';

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.75}
      style={styles.row}
      accessibilityRole="button"
      accessibilityLabel={`${appName}, ${statusText}`}
    >
      <View style={styles.iconContainer}>
        {renderIcon()}
      </View>
      <View style={styles.infoCol}>
        <Text style={styles.appName} numberOfLines={1}>
          {appName}
        </Text>
        <Text style={styles.appStatus}>{statusText}</Text>
      </View>
      <View style={styles.chevronWrap}>
        <Text style={styles.chevron}>›</Text>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  row: {
    height: 66,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.045)',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  rowPressed: {
    opacity: 0.85,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  iconContainer: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  appIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
  },
  fallbackIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.055)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallbackLetter: {
    fontFamily: Design.fonts.semibold,
    fontSize: 16,
    fontWeight: '600',
    color: '#FCFBFD',
  },
  infoCol: {
    flex: 1,
    justifyContent: 'center',
    gap: 2,
  },
  appName: {
    fontFamily: Design.fonts.medium,
    fontSize: 15,
    color: '#FCFBFD',
    letterSpacing: -0.2,
  },
  appStatus: {
    fontFamily: Design.fonts.regular,
    fontSize: 12.5,
    color: '#A6A1A1',
  },
  chevronWrap: {
    paddingLeft: 8,
  },
  chevron: {
    fontSize: 20,
    color: '#A6A1A1',
    lineHeight: 20,
  },
});
