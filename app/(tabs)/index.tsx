import React, { useMemo, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  TouchableOpacity,
  Platform,
  StatusBar,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ProtectedAppRow } from '../../src/components/ui/ProtectedAppRow';
import { SettingsGuideModal } from '../../src/components/ui/SettingsGuideModal';
import { VoidIcon } from '../../src/components/ui/VoidIcon';
import { useVoidStore } from '../../src/store/useVoidStore';
import { getInstalledApps, prettifyFallbackName } from '../../src/services/installedApps';
import {
  checkAllPermissions,
  setupAppStateListener,
  openUsageStatsSettingsDirect,
  openAccessibilitySettingsDirect,
  openOverlaySettingsDirect,
} from '../../src/services/permissions';
import { Design } from '../../src/theme/design';
import { useScrollNavBar } from '../../src/hooks/useScrollNavBar';

export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scrollNavBar = useScrollNavBar();

  const selectedAppIds = useVoidStore((s) => s.selectedAppIds);
  const permissions = useVoidStore((s) => s.permissions);
  const updatePermissionStatus = useVoidStore((s) => s.updatePermissionStatus);
  const getDailyPassesRemaining = useVoidStore((s) => s.getDailyPassesRemaining);
  const getAppDuration = useVoidStore((s) => s.getAppDuration);

  const [installedAppsList, setInstalledAppsList] = useState<
    Array<{ packageName: string; appName: string; icon?: string | null }>
  >([]);
  const [guideVisible, setGuideVisible] = useState(false);

  // Fetch installed apps on mount
  useEffect(() => {
    let mounted = true;
    getInstalledApps()
      .then((apps) => {
        if (mounted && apps && apps.length > 0) {
          setInstalledAppsList(apps);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  // Real-time Android permissions checking & AppState listener
  useEffect(() => {
    let mounted = true;
    const refreshPerms = async () => {
      const perms = await checkAllPermissions();
      if (mounted) {
        updatePermissionStatus('usageStats', perms.usageStats);
        updatePermissionStatus('overlay', perms.overlay);
        updatePermissionStatus('accessibility', perms.accessibility);
        updatePermissionStatus('notifications', perms.notifications);
      }
    };

    void refreshPerms();

    const cleanup = setupAppStateListener((perms) => {
      if (mounted) {
        updatePermissionStatus('usageStats', perms.usageStats);
        updatePermissionStatus('overlay', perms.overlay);
        updatePermissionStatus('accessibility', perms.accessibility);
        updatePermissionStatus('notifications', perms.notifications);
      }
    });

    return () => {
      mounted = false;
      cleanup();
    };
  }, [updatePermissionStatus]);

  // Selected apps list
  const displayApps = useMemo(() => {
    if (selectedAppIds && selectedAppIds.length > 0) {
      return selectedAppIds.map((pkg) => {
        const found = installedAppsList.find((a) => a.packageName === pkg);
        return {
          packageName: pkg,
          appName: found?.appName || prettifyFallbackName(pkg),
          icon: found?.icon || null,
        };
      });
    }
    return [];
  }, [selectedAppIds, installedAppsList]);

  const handleAppPress = (pkg: string, name: string) => {
    router.push({
      pathname: '/app-detail' as any,
      params: { packageName: pkg, appName: name },
    });
  };

  // System permissions status
  const isAndroid = Platform.OS === 'android';
  const hasAccessibility = permissions.accessibility;
  const hasOverlay = permissions.overlay;
  const hasUsage = permissions.usageStats;
  const allPermissionsGranted = !isAndroid || (hasAccessibility && hasOverlay && hasUsage);

  return (
    <View style={styles.rootContainer}>
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />

      <View style={styles.container}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingTop: Math.max(insets.top, 24) + 16, paddingBottom: insets.bottom + 120 },
          ]}
          showsVerticalScrollIndicator={false}
          onScroll={scrollNavBar.onScroll}
          scrollEventThrottle={scrollNavBar.scrollEventThrottle}
        >
          {/* Clean, Restrained Header with Plus Icon Button */}
          <View style={styles.header}>
            <View style={styles.headerTitleWrap}>
              <Text style={styles.sectionTitle}>Guarded apps</Text>
              {displayApps.length > 0 && (
                <Text style={styles.sectionSubtitle}>
                  {displayApps.length} {displayApps.length === 1 ? 'application' : 'applications'} shielded
                </Text>
              )}
            </View>

            <TouchableOpacity
              style={styles.plusButton}
              activeOpacity={0.75}
              onPress={() => router.push('/apps' as any)}
              hitSlop={12}
              accessibilityLabel="Select apps to guard"
            >
              <VoidIcon name="plus" size={18} color="#D0D4DC" strokeWidth={2.2} />
            </TouchableOpacity>
          </View>

          {/* Android Permissions Alert (Strictly silver aesthetics - NO ORANGE) */}
          {isAndroid && !allPermissionsGranted && (
            <View style={styles.permissionAlert}>
              <View style={styles.permissionAlertLeft}>
                <VoidIcon name="shield" size={18} color="#D0D4DC" strokeWidth={2} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.permissionAlertTitle}>System permission required</Text>
                  <Text style={styles.permissionAlertDesc}>
                    {!hasAccessibility
                      ? 'Enable Accessibility Service to shield apps.'
                      : !hasOverlay
                      ? 'Allow Display Over Other Apps to display the pause.'
                      : 'Grant Usage Access for timing.'}
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                style={styles.permissionBtn}
                activeOpacity={0.8}
                onPress={async () => {
                  if (!hasAccessibility) await openAccessibilitySettingsDirect();
                  else if (!hasOverlay) await openOverlaySettingsDirect();
                  else await openUsageStatsSettingsDirect();
                }}
              >
                <Text style={styles.permissionBtnText}>Enable</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Guarded Apps List */}
          {displayApps.length > 0 ? (
            <View style={styles.appsList}>
              {displayApps.map((app, index: number) => (
                <ProtectedAppRow
                  key={`${app.packageName}-${index}`}
                  appName={app.appName}
                  packageName={app.packageName}
                  icon={app.icon}
                  passesRemaining={getDailyPassesRemaining(app.packageName)}
                  durationMinutes={getAppDuration(app.packageName)}
                  onPress={() => handleAppPress(app.packageName, app.appName)}
                />
              ))}
            </View>
          ) : (
            <View style={styles.emptyState}>
              <VoidIcon name="shield" size={32} color="#D0D4DC" strokeWidth={1.5} />
              <Text style={styles.emptyTitle}>No apps guarded</Text>
              <Text style={styles.emptyDesc}>
                Choose the apps you want Void to shield with mindful pauses before scrolling.
              </Text>
              <View style={styles.emptyActions}>
                <TouchableOpacity
                  style={styles.emptyButton}
                  activeOpacity={0.85}
                  onPress={() => router.push('/apps' as any)}
                >
                  <Text style={styles.emptyButtonText}>Select apps</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.guideButton}
                  activeOpacity={0.8}
                  onPress={() => setGuideVisible(true)}
                >
                  <Text style={styles.guideButtonText}>Settings guide</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </ScrollView>
      </View>

      <SettingsGuideModal
        visible={guideVisible}
        onClose={() => setGuideVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  rootContainer: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  scroll: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  scrollContent: {
    paddingHorizontal: 20,
    gap: 16,
  },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
    marginBottom: 4,
  },
  headerTitleWrap: {
    gap: 2,
  },
  sectionTitle: {
    fontFamily: Design.fonts.semibold,
    fontSize: 22,
    color: '#FCFBFD',
    letterSpacing: -0.4,
  },
  sectionSubtitle: {
    fontFamily: Design.fonts.regular,
    fontSize: 13,
    color: '#A6A1A1',
  },
  plusButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#3C3C3C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusButtonPressed: {
    backgroundColor: '#484848',
  },

  // Minimal Permission Alert (strictly #161616, #D0D4DC, #F2F4F8 silver - zero orange, zero yellow)
  permissionAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: '#161616',
    borderWidth: 1,
    borderColor: 'rgba(242, 244, 248, 0.05)',
    gap: 12,
  },
  permissionAlertLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  permissionAlertTitle: {
    fontFamily: Design.fonts.medium,
    fontSize: 13,
    color: '#F2F4F8',
  },
  permissionAlertDesc: {
    fontFamily: Design.fonts.regular,
    fontSize: 11,
    color: '#D0D4DC',
    lineHeight: 15,
  },
  permissionBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#F2F4F8',
  },
  permissionBtnText: {
    fontFamily: Design.fonts.semibold,
    fontSize: 11,
    color: '#010101',
  },

  // Apps List
  appsList: {
    gap: 8,
  },

  // Empty State
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 64,
    gap: 12,
  },
  emptyTitle: {
    fontFamily: Design.fonts.semibold,
    fontSize: 17,
    color: '#F2F4F8',
  },
  emptyDesc: {
    fontFamily: Design.fonts.regular,
    fontSize: 13,
    color: '#969BA6',
    textAlign: 'center',
    lineHeight: 18,
    maxWidth: 280,
  },
  emptyActions: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  emptyButton: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: '#F2F4F8',
  },
  emptyButtonText: {
    fontFamily: Design.fonts.semibold,
    fontSize: 13,
    color: '#010101',
  },
  guideButton: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(242, 244, 248, 0.06)',
  },
  guideButtonText: {
    fontFamily: Design.fonts.medium,
    fontSize: 13,
    color: '#FCFBFD',
  },
});
