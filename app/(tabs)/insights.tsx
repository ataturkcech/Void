import React, { useMemo, useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Platform,
  Image,
  Pressable,
  TouchableOpacity,
  Modal,
} from 'react-native';
import { useRouter } from 'expo-router';
import Svg, { Circle, G } from 'react-native-svg';
import { Screen } from '../../src/components/ui/Screen';
import { Design } from '../../src/theme/design';
import { useVoidStore } from '../../src/store/useVoidStore';
import {
  formatDuration,
  type InstalledApp,
  getAppIconSource,
} from '../../src/types/void';
import { StatisticsRepository } from '../../src/services/statisticsRepository';
import { getInstalledApps, getAppIcon } from '../../src/services/installedApps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { checkAllPermissions, setupAppStateListener } from '../../src/services/permissions';
import { useScrollNavBar } from '../../src/hooks/useScrollNavBar';

const ANDROID_CUTOUT_FALLBACK = 28;

interface AdviceAppTarget {
  app: InstalledApp;
  unmindfulCount: number;
  daysActive: number;
  recommendation: string;
}

export default function InsightsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scrollNavBar = useScrollNavBar();
  const tabBarHeight = (Platform.OS === 'ios' ? 49 : 56) + Math.max(insets.bottom, 0);

  const selectedAppIds = useVoidStore((s) => s.selectedAppIds ?? []);
  const statsByApp = useVoidStore((s) => s.statsByApp ?? {});
  const events = useVoidStore((s) => s.interventionEvents ?? []);
  const avgSessionMinutes = useVoidStore((s) => s.settings.avgSessionMinutes);
  const updatePermissionStatus = useVoidStore((s) => s.updatePermissionStatus);
  const setAppDuration = useVoidStore((s) => s.setAppDuration);
  const setAppAntiScroll = useVoidStore((s) => s.setAppAntiScroll);

  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? ANDROID_CUTOUT_FALLBACK : 0,
  );
  const contentPaddingTop = topInset + 16;
  const contentPaddingBottom = tabBarHeight + 36;

  const [installedApps, setInstalledApps] = useState<InstalledApp[]>([]);
  const [selectedAdvice, setSelectedAdvice] = useState<AdviceAppTarget | null>(null);

  useEffect(() => {
    let mounted = true;
    const fetchApps = async () => {
      const perms = await checkAllPermissions();
      if (mounted) {
        updatePermissionStatus('usageStats', perms.usageStats);
        updatePermissionStatus('overlay', perms.overlay);
        updatePermissionStatus('accessibility', perms.accessibility);
        updatePermissionStatus('notifications', perms.notifications);
      }
      const apps = await getInstalledApps();
      if (mounted) {
        setInstalledApps(apps);
        const topPkgs = selectedAppIds.slice(0, 10);
        if (topPkgs.length > 0) {
          void Promise.all(
            topPkgs.map(async (pkg) => {
              const icon = await getAppIcon(pkg);
              return [pkg, icon] as const;
            })
          ).then((pairs) => {
            if (!mounted) return;
            const iconMap = new Map(pairs.filter(([, ic]) => !!ic));
            if (iconMap.size > 0) {
              setInstalledApps((prev) =>
                prev.map((a) => (iconMap.has(a.packageName) ? { ...a, icon: iconMap.get(a.packageName) ?? a.icon } : a))
              );
            }
          });
        }
      }
    };

    void fetchApps();
    const cleanup = setupAppStateListener((perms) => {
      if (mounted) {
        updatePermissionStatus('usageStats', perms.usageStats);
        updatePermissionStatus('overlay', perms.overlay);
        updatePermissionStatus('accessibility', perms.accessibility);
        updatePermissionStatus('notifications', perms.notifications);
        void fetchApps();
      }
    });

    return () => {
      mounted = false;
      cleanup();
    };
  }, [updatePermissionStatus]);

  // Least successful apps (apps with most unmindful/passed opens)
  const leastSuccessfulApps = useMemo(() => {
    const list = StatisticsRepository.getTopTemptations(
      events,
      installedApps,
      avgSessionMinutes,
      statsByApp,
      selectedAppIds
    );
    const guarded = list.filter(
      (temp) => selectedAppIds.includes(temp.app.packageName) && temp.passCount > 0
    );

    return guarded.slice(0, 5).map((item) => {
      const unmindfulCount = item.passCount;
      const distinctDays = new Set<string>();
      for (const e of events) {
        if (
          e.packageName === item.app.packageName &&
          (e.continued || e.passRequested || e.result === 'PASSED')
        ) {
          const d = new Date(e.timestamp);
          distinctDays.add(`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`);
        }
      }
      const daysActive = Math.max(1, distinctDays.size);
      return {
        app: item.app,
        unmindfulCount,
        daysActive,
        recommendation: `Set a 3-minute opening duration and turn on Anti-Scroll reminder for ${item.app.appName} to break the scrolling loop.`,
      };
    });
  }, [events, installedApps, avgSessionMinutes, statsByApp, selectedAppIds]);

  // Sessions stats: Total, Mindful opens, Time saved
  const sessionsStats = useMemo(() => {
    const resisted = StatisticsRepository.getResistedAttempts(events, statsByApp);
    const passed = StatisticsRepository.getPassCount(events, statsByApp);
    const total = resisted + passed;
    const savedMins = resisted * avgSessionMinutes;

    return {
      total,
      mindful: resisted,
      timeSaved: formatDuration(savedMins),
    };
  }, [events, statsByApp, avgSessionMinutes]);

  // Opening reasons breakdown with percentages
  const openingReasons = useMemo(() => {
    return StatisticsRepository.getIntentionBreakdown(events);
  }, [events]);

  const handleApplyAdvice = (advice: AdviceAppTarget) => {
    setAppDuration(advice.app.packageName, 3);
    setAppAntiScroll(advice.app.packageName, 5);
    setSelectedAdvice(null);
  };

  // Donut chart angles calculation
  const donutSegments = useMemo(() => {
    const total = openingReasons.reduce((acc, r) => acc + r.percentage, 0) || 100;
    let accumulated = 0;
    const colors = ['#8FA0FF', '#6070DF', 'rgba(255, 255, 255, 0.28)'];

    return openingReasons.map((r, index) => {
      const strokeDash = (r.percentage / total) * 100;
      const strokeOffset = 100 - accumulated;
      accumulated += strokeDash;
      return {
        reason: r.reason,
        percentage: r.percentage,
        color: colors[index % colors.length],
        strokeDash: `${strokeDash} ${100 - strokeDash}`,
        strokeOffset,
      };
    });
  }, [openingReasons]);

  return (
    <Screen scrollable={false} padding={false}>
      <ScrollView
        onScroll={scrollNavBar.onScroll}
        scrollEventThrottle={scrollNavBar.scrollEventThrottle}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingTop: contentPaddingTop, paddingBottom: contentPaddingBottom },
        ]}
      >
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Insights</Text>
        </View>

        {/* Section 1: Your least successful apps */}
        <View style={styles.section}>
          <Text style={styles.sectionHeader}>Your least successful apps</Text>

          {leastSuccessfulApps.length > 0 ? (
            <View style={styles.cardGroup}>
              {leastSuccessfulApps.map((item, idx) => {
                const hasIcon = !!item.app.icon && item.app.icon.length > 0;
                return (
                  <View key={item.app.packageName}>
                    <View style={styles.leastSuccessfulRow}>
                      <Pressable
                        style={styles.rowMain}
                        onPress={() => {
                          router.push({
                            pathname: '/app-detail' as any,
                            params: {
                              packageName: item.app.packageName,
                              appName: item.app.appName,
                            },
                          });
                        }}
                      >
                        <View style={styles.iconContainer}>
                          {hasIcon ? (
                            <Image
                              source={getAppIconSource(item.app.icon!)}
                              style={styles.appIcon}
                              fadeDuration={0}
                            />
                          ) : (
                            <View style={styles.fallbackIcon}>
                              <Text style={styles.fallbackLetter}>
                                {item.app.appName.charAt(0).toUpperCase()}
                              </Text>
                            </View>
                          )}
                        </View>

                        <View style={styles.rowInfo}>
                          <Text style={styles.rowTitle} numberOfLines={1}>
                            {item.app.appName}
                          </Text>
                          <Text style={styles.rowSubtitle}>
                            {item.daysActive}d {item.unmindfulCount}x unmindful
                          </Text>
                        </View>
                      </Pressable>

                      {/* Fix Advice Pill Button */}
                      <TouchableOpacity
                        style={styles.fixButton}
                        activeOpacity={0.75}
                        onPress={() => setSelectedAdvice(item)}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={`Fix advice for ${item.app.appName}`}
                      >
                        <Text style={styles.fixButtonText}>fix ?</Text>
                      </TouchableOpacity>
                    </View>
                    {idx < leastSuccessfulApps.length - 1 && <View style={styles.rowDivider} />}
                  </View>
                );
              })}
            </View>
          ) : (
            <Pressable
              style={styles.emptyCard}
              onPress={() => router.push('/apps' as any)}
            >
              <Text style={styles.emptyText}>
                No unmindful sessions recorded. Tap to shield apps.
              </Text>
            </Pressable>
          )}
        </View>

        {/* Section 2: Sessions */}
        <View style={styles.section}>
          <Text style={styles.sectionHeader}>Sessions</Text>

          <View style={styles.cardGroup}>
            <View style={styles.sessionsGrid}>
              <View style={styles.sessionItem}>
                <Text style={styles.sessionItemLabel}>Total</Text>
                <Text style={styles.sessionItemValue}>{sessionsStats.total}</Text>
              </View>

              <View style={styles.sessionDivider} />

              <View style={styles.sessionItem}>
                <Text style={styles.sessionItemLabel}>Mindful opens</Text>
                <Text style={styles.sessionItemValue}>{sessionsStats.mindful}</Text>
              </View>

              <View style={styles.sessionDivider} />

              <View style={styles.sessionItem}>
                <Text style={styles.sessionItemLabel}>Time saved</Text>
                <Text style={styles.sessionItemValue}>{sessionsStats.timeSaved}</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Section 3: Opening reasons (with donut chart) */}
        <View style={styles.section}>
          <Text style={styles.sectionHeader}>Opening reasons</Text>

          {openingReasons.length > 0 ? (
            <View style={styles.reasonsCard}>
              {/* Donut Chart representation */}
              <View style={styles.donutContainer}>
                <Svg width={110} height={110} viewBox="0 0 36 36">
                  <G transform="rotate(-90 18 18)">
                    {donutSegments.map((seg, i) => (
                      <Circle
                        key={i}
                        cx={18}
                        cy={18}
                        r={15.91549430918954}
                        fill="transparent"
                        stroke={seg.color}
                        strokeWidth={3.8}
                        strokeDasharray={seg.strokeDash}
                        strokeDashoffset={seg.strokeOffset}
                      />
                    ))}
                  </G>
                </Svg>
              </View>

              {/* Reasons breakdown list */}
              <View style={styles.reasonsListCol}>
                {openingReasons.map((item, idx) => (
                  <View key={item.reason} style={styles.reasonRowItem}>
                    <View
                      style={[
                        styles.reasonDot,
                        {
                          backgroundColor:
                            idx === 0
                              ? '#8FA0FF'
                              : idx === 1
                              ? '#6070DF'
                              : 'rgba(255, 255, 255, 0.28)',
                        },
                      ]}
                    />
                    <Text style={styles.reasonLabelText}>{item.reason}</Text>
                    <Text style={styles.reasonValueText}>
                      {item.count} ({item.percentage}%)
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          ) : (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>No opening reasons recorded yet.</Text>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Mindful Advice Modal */}
      {selectedAdvice && (
        <Modal
          visible={!!selectedAdvice}
          transparent
          animationType="fade"
          onRequestClose={() => setSelectedAdvice(null)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.adviceSheet}>
              <Text style={styles.adviceTitle}>
                Mindful advice: {selectedAdvice.app.appName}
              </Text>
              <Text style={styles.adviceBody}>{selectedAdvice.recommendation}</Text>

              <View style={styles.adviceActions}>
                <Pressable
                  style={styles.adviceCancelBtn}
                  onPress={() => setSelectedAdvice(null)}
                >
                  <Text style={styles.adviceCancelText}>Dismiss</Text>
                </Pressable>

                <Pressable
                  style={styles.adviceApplyBtn}
                  onPress={() => handleApplyAdvice(selectedAdvice)}
                >
                  <Text style={styles.adviceApplyText}>Apply limit</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingHorizontal: 20,
    gap: 20,
    backgroundColor: 'transparent',
  },
  header: {
    paddingTop: 4,
    gap: 2,
  },
  headerTitle: {
    fontFamily: Design.fonts.semibold,
    fontSize: 24,
    color: '#FCFBFD',
    letterSpacing: -0.5,
  },
  section: {
    gap: 10,
  },
  sectionHeader: {
    fontFamily: Design.fonts.semibold,
    fontSize: 16,
    color: '#FCFBFD',
    letterSpacing: -0.3,
  },
  cardGroup: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 22,
    overflow: 'hidden',
  },
  leastSuccessfulRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  rowMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  appIcon: {
    width: 40,
    height: 40,
  },
  fallbackIcon: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  fallbackLetter: {
    fontFamily: Design.fonts.bold,
    fontSize: 18,
    color: '#FCFBFD',
  },
  rowInfo: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    fontFamily: Design.fonts.medium,
    fontSize: 15,
    color: '#FCFBFD',
  },
  rowSubtitle: {
    fontFamily: Design.fonts.regular,
    fontSize: 12.5,
    color: '#A6A1A1',
  },
  fixButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: 'rgba(143, 160, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(143, 160, 255, 0.35)',
  },
  fixButtonPressed: {
    backgroundColor: 'rgba(143, 160, 255, 0.28)',
  },
  fixButtonText: {
    fontFamily: Design.fonts.semibold,
    fontSize: 12,
    color: '#8FA0FF',
  },
  rowDivider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    marginLeft: 68,
  },
  emptyCard: {
    padding: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  emptyText: {
    fontFamily: Design.fonts.regular,
    fontSize: 14,
    color: '#A6A1A1',
    textAlign: 'center',
  },
  sessionsGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 18,
    paddingHorizontal: 12,
  },
  sessionItem: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  sessionItemLabel: {
    fontFamily: Design.fonts.regular,
    fontSize: 12,
    color: '#A6A1A1',
    textAlign: 'center',
  },
  sessionItemValue: {
    fontFamily: Design.fonts.semibold,
    fontSize: 18,
    color: '#FCFBFD',
    textAlign: 'center',
  },
  sessionDivider: {
    width: 1,
    height: 32,
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
  },
  reasonsCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 22,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
  },
  donutContainer: {
    width: 110,
    height: 110,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reasonsListCol: {
    flex: 1,
    gap: 12,
  },
  reasonRowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  reasonDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  reasonLabelText: {
    flex: 1,
    fontFamily: Design.fonts.regular,
    fontSize: 13,
    color: '#A6A1A1',
  },
  reasonValueText: {
    fontFamily: Design.fonts.medium,
    fontSize: 13,
    color: '#FCFBFD',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  adviceSheet: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#161616',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    padding: 22,
    gap: 12,
  },
  adviceTitle: {
    fontFamily: Design.fonts.semibold,
    fontSize: 17,
    color: '#FCFBFD',
  },
  adviceBody: {
    fontFamily: Design.fonts.regular,
    fontSize: 14,
    color: '#A6A1A1',
    lineHeight: 20,
  },
  adviceActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  adviceCancelBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  adviceCancelText: {
    fontFamily: Design.fonts.medium,
    fontSize: 13,
    color: '#A6A1A1',
  },
  adviceApplyBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 14,
    backgroundColor: '#8FA0FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  adviceApplyText: {
    fontFamily: Design.fonts.semibold,
    fontSize: 13,
    color: '#080707',
  },
});
