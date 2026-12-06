import React, { memo } from 'react';
import { View, Text, Pressable, StyleSheet, ActivityIndicator, Image, Platform } from 'react-native';
import { Design } from '../../theme/design';
import { APP_CATEGORY_META, getAppCategory, getAppIconSource, type InstalledApp } from '../../types/void';
import { VoidIcon } from './VoidIcon';

const AppIconImage = memo(function AppIconImage({ icon }: { icon: string }) {
  return (
    <Image
      source={getAppIconSource(icon)}
      style={styles.appIcon}
      resizeMode="cover"
      fadeDuration={0}
    />
  );
});

type AppStatCardProps = {
  app: InstalledApp;
  opensLast24h: number;
  preventedCount: number;
  minutesSaved: number;
  showTimeSaved?: boolean;
  passActive: boolean;
  loading?: boolean;
  onOpen?: () => void;
  accent?: string;
};

export const AppStatCard = memo(function AppStatCard({
  app,
  opensLast24h,
  preventedCount,
  minutesSaved,
  showTimeSaved = true,
  passActive,
  loading = false,
  onOpen,
}: AppStatCardProps) {
  const category = getAppCategory(app);
  const meta = APP_CATEGORY_META[category] ?? APP_CATEGORY_META.other;
  const hasIcon = !!app.icon && app.icon.length > 0;

  const totalAttempts = opensLast24h + preventedCount;

  return (
    <Pressable
      onPress={onOpen}
      disabled={loading || !onOpen}
      style={({ pressed }) => [
        styles.card,
        pressed && styles.cardPressed,
      ]}
    >
      <View style={styles.header}>
        <View style={styles.iconWrap}>
          {hasIcon ? (
            <AppIconImage icon={app.icon!} />
          ) : (
            <View style={[styles.fallbackIconWrap, { backgroundColor: `${meta.color}14` }]}>
              <VoidIcon name={meta.icon} size={18} color={meta.color} />
            </View>
          )}
        </View>
        <View style={styles.nameWrap}>
          <Text style={styles.appName} numberOfLines={2}>{app.appName}</Text>
        </View>
        <View style={styles.actionWrap}>
          {loading && <ActivityIndicator size="small" color={Design.colors.text} />}
        </View>
      </View>

      <View style={styles.statsGrid}>
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{totalAttempts}</Text>
          <Text style={styles.statLabel}>Attempts</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={[styles.statValue, { color: Design.colors.success }]}>{preventedCount}</Text>
          <Text style={styles.statLabel}>Blocked</Text>
        </View>
        {showTimeSaved && (
          <View style={styles.statItem}>
            <Text style={styles.statValue}>
              {minutesSaved >= 60 ? `${Math.floor(minutesSaved / 60)}h` : `${minutesSaved}m`}
            </Text>
            <Text style={styles.statLabel}>Saved</Text>
          </View>
        )}
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: {
    backgroundColor: Design.colors.surfaceCard,
    borderRadius: Design.radius.lg,
    borderWidth: 1,
    borderColor: Design.colors.border,
    padding: Design.spacing.lg,
    gap: Design.spacing.lg,
  },
  cardPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.99 }],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Design.spacing.md,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: Design.radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    overflow: 'hidden',
  },
  appIcon: {
    width: 40,
    height: 40,
    borderRadius: Design.radius.sm,
  },
  fallbackIconWrap: {
    width: 40,
    height: 40,
    borderRadius: Design.radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameWrap: {
    flex: 1,
    gap: 4,
    minWidth: 0,
  },
  appName: {
    color: Design.colors.text,
    fontFamily: Design.fonts.semibold,
    fontSize: 15,
    letterSpacing: -0.1,
  },
  actionWrap: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  playBtn: {
    width: 34,
    height: 34,
    borderRadius: Design.radius.pill,
    backgroundColor: Design.colors.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playBtnPass: {
    backgroundColor: `${Design.colors.warning}20`,
    borderWidth: 1,
    borderColor: `${Design.colors.warning}40`,
  },
  statsGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Design.spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Design.colors.border,
  },
  statItem: {
    flex: 1,
    alignItems: 'flex-start',
    gap: 2,
  },
  statValue: {
    color: Design.colors.text,
    fontFamily: Design.fonts.bold,
    fontSize: 17,
    letterSpacing: -0.3,
  },
  statLabel: {
    color: Design.colors.textSubtle,
    fontFamily: Design.fonts.medium,
    fontSize: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
});
