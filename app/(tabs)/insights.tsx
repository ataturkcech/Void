import React, { useMemo, useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Platform,
  Image,
  Pressable,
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

interface LeastSuccessfulBarItem {
  app: InstalledApp;
  unmindfulCount: number;
  resistedCount: number;
  totalAttempts: number;
  resistRate: number;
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

  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? ANDROID_CUTOUT_FALLBACK : 0,
  );
  const contentPaddingTop = topInset + 16;
  const contentPaddingBottom = tabBarHeight + 36;

  const [installedApps, setInstalledApps] = useState<InstalledApp[]>([]);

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
  const leastSuccessfulApps: LeastSuccessfulBarItem[] = useMemo(() => {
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
      const eventResisted = events.filter(
        (e) => e.packageName === item.app.packageName && (e.result === 'CLOSED' || e.dismissed)
      ).length;
      const resistedCount = Math.max(
        statsByApp[item.app.packageName]?.preventedCount ?? 0,
        eventResisted
      );
      const totalAttempts = unmindfulCount + resistedCount;
      const resistRate = totalAttempts > 0 ? Math.round((resistedCount / totalAttempts) * 100) : 0;

      return {
        app: item.app,
        unmindfulCount,
        resistedCount,
        totalAttempts,
        resistRate,
      };
    });
  }, [events, installedApps, avgSessionMinutes, statsByApp, selectedAppIds]);

  const maxBarTotal = useMemo(() => {
    return leastSuccessfulApps.reduce((max, item) => Math.max(max, item.totalAttempts), 1);
  }, [leastSuccessfulApps]);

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

        {/* Section 1: Your least successful apps (Visual Bar Chart) */}
        <View style={styles.section}>
          <Text style={styles.sectionHeader}>Your least successful apps</Text>

          {leastSuccessfulApps.length > 0 ? (
            <View style={styles.barsCard}>
              <View style={styles.barsList}>
                {leastSuccessfulApps.map((item) => {
                  const hasIcon = !!item.app.icon && item.app.icon.length > 0;
                  const totalWidthPct = Math.max(8, Math.round((item.totalAttempts / maxBarTotal) * 100));
                  const unmindfulSharePct =
                    item.totalAttempts > 0
                      ? Math.round((item.unmindfulCount / item.totalAttempts) * totalWidthPct)
                      : totalWidthPct;
                  const resistedSharePct = Math.max(0, totalWidthPct - unmindfulSharePct);

                  return (
                    <Pressable
                      key={item.app.packageName}
                      style={styles.barRowItem}
                      onPress={() => {
                        router.push({
                          pathname: '/app-stats' as any,
                          params: {
                            packageName: item.app.packageName,
                            appName: item.app.appName,
                          },
                        });
                      }}
                    >
                      <View style={styles.barRowHeader}>
                        <View style={styles.barAppIdentity}>
                          <View style={styles.barIconWrap}>
                            {hasIcon ? (
                              <Image
                                source={getAppIconSource(item.app.icon!)}
                                style={styles.barAppIcon}
                                fadeDuration={0}
                              />
                            ) : (
                              <View style={styles.barFallbackIcon}>
                                <Text style={styles.barFallbackLetter}>
                                  {item.app.appName.charAt(0).toUpperCase()}
                                </Text>
                              </View>
                            )}
                          </View>
                          <Text style={styles.barAppName} numberOfLines={1}>
                            {item.app.appName}
                          </Text>
                        </View>
                        <Text style={styles.barMetricText}>
                          {item.resistRate}% resisted
                        </Text>
                      </View>

                      <View style={styles.barTrack}>
                        {unmindfulSharePct > 0 && (
                          <View
                            style={[
                              styles.barFillUnmindful,
                              { width: `${unmindfulSharePct}%` },
                            ]}
                          />
                        )}
                        {resistedSharePct > 0 && (
                          <View
                            style={[
                              styles.barFillResisted,
                              { width: `${resistedSharePct}%` },
                            ]}
                          />
                        )}
                      </View>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.chartLegendRow}>
                <View style={styles.chartLegendItem}>
                  <View style={[styles.chartLegendDot, { backgroundColor: '#8FA0FF' }]} />
                  <Text style={styles.chartLegendText}>Unmindful</Text>
                </View>
                <View style={styles.chartLegendItem}>
                  <View style={[styles.chartLegendDot, { backgroundColor: 'rgba(255, 255, 255, 0.24)' }]} />
                  <Text style={styles.chartLegendText}>Resisted</Text>
                </View>
              </View>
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
    borderColor: 'rgba(255, 255, 255, 0.045)',
    borderRadius: 22,
    overflow: 'hidden',
  },
  barsCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.045)',
    borderRadius: 22,
    padding: 18,
    gap: 14,
  },
  chartLegendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 14,
  },
  chartLegendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chartLegendDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  chartLegendText: {
    fontFamily: Design.fonts.regular,
    fontSize: 11.5,
    color: '#A6A1A1',
  },
  barsList: {
    gap: 14,
  },
  barRowItem: {
    gap: 7,
  },
  barRowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  barAppIdentity: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    minWidth: 0,
  },
  barIconWrap: {
    width: 26,
    height: 26,
    borderRadius: 7,
    overflow: 'hidden',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    flexShrink: 0,
  },
  barAppIcon: {
    width: 26,
    height: 26,
  },
  barFallbackIcon: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  barFallbackLetter: {
    fontFamily: Design.fonts.semibold,
    fontSize: 12,
    color: '#FCFBFD',
  },
  barAppName: {
    flex: 1,
    fontFamily: Design.fonts.medium,
    fontSize: 14,
    color: '#FCFBFD',
  },
  barMetricText: {
    fontFamily: Design.fonts.regular,
    fontSize: 12,
    color: '#A6A1A1',
    flexShrink: 0,
  },
  barTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    flexDirection: 'row',
    overflow: 'hidden',
  },
  barFillUnmindful: {
    height: '100%',
    backgroundColor: '#8FA0FF',
  },
  barFillResisted: {
    height: '100%',
    backgroundColor: 'rgba(255, 255, 255, 0.24)',
  },
  emptyCard: {
    padding: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.045)',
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
    borderColor: 'rgba(255, 255, 255, 0.045)',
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
});
