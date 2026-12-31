import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, AppState, Platform } from 'react-native';
import { Design } from '../../theme/design';
import { useVoidStore } from '../../store/useVoidStore';
import {
  checkAllPermissions,
  openAccessibilitySettingsDirect,
  openUsageStatsSettingsDirect,
  openOverlaySettingsDirect,
} from '../../services/permissions';
import {
  isIgnoringBatteryOptimizations,
  openOemAutostartSettings,
  hasBackgroundPopupPermission,
  openBackgroundPopupSettings,
} from '../../services/nativeVoid';

type MissingPerms = {
  accessibility: boolean;
  usageStats: boolean;
  overlay: boolean;
  backgroundPopup: boolean;
  batteryOpt: boolean;
};

export function PermissionWatchdogGate({ suppressed }: { suppressed?: boolean }) {
  const hydrated = useVoidStore((s) => s.hydrated);
  const onboardingComplete = useVoidStore((s) => s.onboardingComplete);
  const detoxEnabled = useVoidStore((s) => s.settings.detoxEnabled);
  const selectedCount = useVoidStore((s) => s.selectedAppIds.length);

  const [missing, setMissing] = useState<MissingPerms | null>(null);

  const refresh = useCallback(async () => {
    if (Platform.OS !== 'android' || !hydrated || !onboardingComplete || !detoxEnabled || selectedCount === 0 || suppressed) {
      setMissing(null);
      return;
    }
    try {
      const [perms, ignoringBattery, bgPopup] = await Promise.all([
        checkAllPermissions(),
        isIgnoringBatteryOptimizations(),
        hasBackgroundPopupPermission(),
      ]);
      const anyCriticalMissing = !perms.accessibility || !perms.usageStats || !perms.overlay || !bgPopup;
      if (anyCriticalMissing) {
        setMissing({
          accessibility: !perms.accessibility,
          usageStats: !perms.usageStats,
          overlay: !perms.overlay,
          backgroundPopup: !bgPopup,
          batteryOpt: !ignoringBattery,
        });
      } else {
        setMissing(null);
      }
    } catch {
      setMissing(null);
    }
  }, [hydrated, onboardingComplete, detoxEnabled, selectedCount, suppressed]);

  useEffect(() => {
    void refresh();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void refresh();
      }
    });
    return () => sub.remove();
  }, [refresh]);

  if (!missing) return null;

  return (
    <View style={[StyleSheet.absoluteFill, styles.container]}>
      <Text style={styles.title}>Protection paused</Text>
        <Text style={styles.subtitle}>
          Required Android permissions were turned off or revoked. Restore them to keep Void active.
        </Text>

        <View style={styles.list}>
          {missing.accessibility && (
            <TouchableOpacity style={styles.row} activeOpacity={0.8} onPress={() => void openAccessibilitySettingsDirect()}>
              <Text style={styles.rowTitle}>Accessibility Service</Text>
              <Text style={styles.rowAction}>Enable</Text>
            </TouchableOpacity>
          )}
          {missing.usageStats && (
            <TouchableOpacity style={styles.row} activeOpacity={0.8} onPress={() => void openUsageStatsSettingsDirect()}>
              <Text style={styles.rowTitle}>Usage Access</Text>
              <Text style={styles.rowAction}>Enable</Text>
            </TouchableOpacity>
          )}
          {missing.overlay && (
            <TouchableOpacity style={styles.row} activeOpacity={0.8} onPress={() => void openOverlaySettingsDirect()}>
              <Text style={styles.rowTitle}>Display Over Other Apps</Text>
              <Text style={styles.rowAction}>Enable</Text>
            </TouchableOpacity>
          )}
          {missing.backgroundPopup && (
            <TouchableOpacity style={styles.row} activeOpacity={0.8} onPress={() => void openBackgroundPopupSettings()}>
              <Text style={styles.rowTitle}>Background Pop-up Windows</Text>
              <Text style={styles.rowAction}>Enable</Text>
            </TouchableOpacity>
          )}
          {missing.batteryOpt && (
            <TouchableOpacity style={styles.row} activeOpacity={0.8} onPress={() => void openOemAutostartSettings()}>
              <Text style={styles.rowTitle}>Battery & Autostart</Text>
              <Text style={styles.rowAction}>Allow</Text>
            </TouchableOpacity>
          )}
        </View>

      <TouchableOpacity style={styles.refreshBtn} activeOpacity={0.8} onPress={() => void refresh()}>
        <Text style={styles.refreshText}>I've restored permissions</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Design.colors.bg,
    paddingHorizontal: Design.spacing.lg,
    justifyContent: 'center',
    zIndex: 1050,
    elevation: 22,
  },
  title: {
    fontFamily: Design.fonts.bold,
    fontSize: 24,
    color: Design.colors.text,
    marginBottom: Design.spacing.xs,
  },
  subtitle: {
    fontFamily: Design.fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: Design.colors.textMuted,
    marginBottom: Design.spacing.lg,
  },
  list: {
    gap: Design.spacing.sm,
    marginBottom: Design.spacing.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Design.colors.surface,
    borderRadius: Design.radius.md,
    borderWidth: 1,
    borderColor: Design.colors.border,
    paddingVertical: Design.spacing.md,
    paddingHorizontal: Design.spacing.md,
  },
  rowTitle: {
    fontFamily: Design.fonts.medium,
    fontSize: 15,
    color: Design.colors.text,
  },
  rowAction: {
    fontFamily: Design.fonts.semibold,
    fontSize: 14,
    color: Design.colors.accent,
  },
  refreshBtn: {
    backgroundColor: Design.colors.accent,
    borderRadius: Design.radius.pill,
    paddingVertical: Design.spacing.md,
    alignItems: 'center',
  },
  refreshText: {
    fontFamily: Design.fonts.semibold,
    fontSize: 15,
    color: Design.colors.bg,
  },
});
