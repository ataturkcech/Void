import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  TouchableOpacity,
  StatusBar,
  LayoutChangeEvent,
} from 'react-native';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { VoidChartCard, HourlyDataPoint, ChartSessionDot } from '../src/components/ui/VoidChartCard';
import { useVoidStore } from '../src/store/useVoidStore';
import { formatDuration, getTodayString } from '../src/types/void';
import { Design } from '../src/theme/design';
import {
  analyzeAppWeakness,
  applyRecommendedAction,
} from '../src/services/weaknessAnalysisEngine';
import { CalmSpreadView } from '../src/components/ui/CalmSpreadView';

type PeriodType = 'today' | '7days' | 'all';

const PERIOD_OPTIONS: { key: PeriodType; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: '7days', label: '7d' },
  { key: 'all', label: 'All' },
];

const PILL_SPRING = {
  damping: 18,
  stiffness: 260,
  mass: 0.7,
};

function SquishyPeriodPill({
  period,
  onChange,
}: {
  period: PeriodType;
  onChange: (p: PeriodType) => void;
}) {
  const [layouts, setLayouts] = useState<Partial<Record<PeriodType, { x: number; width: number }>>>({});
  const activeIndex = PERIOD_OPTIONS.findIndex((o) => o.key === period);
  const animIndex = useSharedValue(activeIndex >= 0 ? activeIndex : 0);
  const pillX = useSharedValue(0);
  const pillWidth = useSharedValue(48);
  const pressed = useSharedValue(0);
  const hasMeasured = useSharedValue(0);

  useEffect(() => {
    const target = layouts[period];
    if (!target) return;
    if (hasMeasured.value === 0) {
      hasMeasured.value = 1;
      pillX.value = target.x;
      pillWidth.value = target.width;
      animIndex.value = activeIndex;
      return;
    }
    pillX.value = withSpring(target.x, PILL_SPRING);
    pillWidth.value = withSpring(target.width, PILL_SPRING);
    animIndex.value = withSpring(activeIndex, PILL_SPRING);
  }, [period, activeIndex, layouts, pillX, pillWidth, animIndex, hasMeasured]);

  const handleLayout = (key: PeriodType) => (e: LayoutChangeEvent) => {
    const { x, width } = e.nativeEvent.layout;
    setLayouts((prev) => {
      const existing = prev[key];
      if (existing && existing.x === x && existing.width === width) return prev;
      return { ...prev, [key]: { x, width } };
    });
  };

  const pillAnimatedStyle = useAnimatedStyle(() => {
    // Squish horizontally mid-flight or on press, matching Toggle physics
    const frac = Math.abs(animIndex.value - Math.round(animIndex.value));
    const midFlight = Math.sin(frac * 2 * Math.PI);
    const stretch = Math.max(midFlight, pressed.value);
    const extraWidth = interpolate(stretch, [0, 1], [0, 6]);
    return {
      transform: [{ translateX: pillX.value - extraWidth / 2 }],
      width: pillWidth.value + extraWidth,
      opacity: hasMeasured.value,
    };
  });

  return (
    <View style={styles.periodPill}>
      <Animated.View style={[styles.periodSlidingBg, pillAnimatedStyle]} />
      {PERIOD_OPTIONS.map((opt) => {
        const isActive = period === opt.key;
        return (
          <Pressable
            key={opt.key}
            onLayout={handleLayout(opt.key)}
            onPress={() => onChange(opt.key)}
            onPressIn={() => {
              pressed.value = withTiming(1, { duration: 100 });
            }}
            onPressOut={() => {
              pressed.value = withSpring(0, PILL_SPRING);
            }}
            style={styles.periodOption}
          >
            <Text style={[styles.periodOptionText, isActive && styles.periodOptionTextActive]}>
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function AppStatsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    packageName?: string;
    appName?: string;
  }>();

  const packageName = params.packageName || 'com.instagram.android';
  const appName = params.appName || 'Application';

  const [period, setPeriod] = useState<PeriodType>('today');
  const [appliedHint, setAppliedHint] = useState(false);

  const statsByApp = useVoidStore((s) => s.statsByApp);
  const interventionEvents = useVoidStore((s) => s.interventionEvents ?? []);
  const dailyPassHistory = useVoidStore((s) => s.dailyPassHistory ?? []);
  const avgSessionMinutes = useVoidStore((s) => s.settings?.avgSessionMinutes ?? 15);
  const breathingSeconds = useVoidStore((s) => s.settings?.breathingSeconds ?? 5);
  const _perAppDurations = useVoidStore((s) => s.perAppDurations);
  const _perAppAntiScroll = useVoidStore((s) => s.perAppAntiScroll);
  const _perAppFocusSchedule = useVoidStore((s) => s.perAppFocusSchedule);
  const _perAppSleepConfig = useVoidStore((s) => s.perAppSleepConfig);
  const getAppPassLimit = useVoidStore((s) => s.getAppPassLimit);
  const setAppPassLimit = useVoidStore((s) => s.setAppPassLimit);
  const getAppDuration = useVoidStore((s) => s.getAppDuration);
  const setAppDuration = useVoidStore((s) => s.setAppDuration);
  const getAppAntiScroll = useVoidStore((s) => s.getAppAntiScroll);
  const setAppAntiScroll = useVoidStore((s) => s.setAppAntiScroll);
  const getAppFocusSchedule = useVoidStore((s) => s.getAppFocusSchedule);
  const updateAppFocusSchedule = useVoidStore((s) => s.updateAppFocusSchedule);
  const getAppSleepConfig = useVoidStore((s) => s.getAppSleepConfig);
  const updateAppSleepConfig = useVoidStore((s) => s.updateAppSleepConfig);
  const updateSettings = useVoidStore((s) => s.updateSettings);

  const appStats = statsByApp[packageName];
  const dailyLimit = getAppPassLimit(packageName);

  // Statistics calculation for selected period
  const stats = useMemo(() => {
    const now = Date.now();
    const todayStr = getTodayString();
    const todayStart = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()).getTime();
    const cutoff7d = now - 7 * 24 * 60 * 60 * 1000;

    let passed = 0;
    let resisted = 0;

    if (period === 'today') {
      const todayEntry = dailyPassHistory.find((h) => h.date === todayStr);
      passed =
        todayEntry?.passesUsedByApp?.[packageName] ??
        interventionEvents.filter((e) => e.packageName === packageName && (e.result === 'PASSED' || (e.passRequested && e.result !== 'EXTENDED')) && e.timestamp >= todayStart).length;
      resisted =
        todayEntry?.preventedByApp?.[packageName] ??
        interventionEvents.filter((e) => e.packageName === packageName && (e.result === 'CLOSED' || e.dismissed) && e.timestamp >= todayStart).length;
    } else if (period === '7days') {
      const cutoff7dStr = getTodayString(new Date(cutoff7d));
      const recentHistory = dailyPassHistory.filter((h) => h.date >= cutoff7dStr && h.date <= todayStr);
      recentHistory.forEach((h) => {
        passed += h.passesUsedByApp?.[packageName] ?? 0;
        resisted += h.preventedByApp?.[packageName] ?? 0;
      });
      if (passed === 0 && resisted === 0) {
        interventionEvents.forEach((e) => {
          if (e.packageName === packageName && e.timestamp >= cutoff7d) {
            if (e.result === 'PASSED' || (e.passRequested && e.result !== 'EXTENDED')) passed++;
            if (e.result === 'CLOSED' || e.dismissed) resisted++;
          }
        });
      }
    } else {
      passed = appStats?.passedCount ?? 0;
      resisted = appStats?.preventedCount ?? 0;
    }

    const total = passed + resisted;
    const savedMins = resisted * avgSessionMinutes;

    return {
      total,
      mindful: resisted,
      passed,
      timeSaved: formatDuration(savedMins),
    };
  }, [period, packageName, appStats, dailyPassHistory, interventionEvents, avgSessionMinutes]);

  // Hourly curve data (full 0..24h)
  const chartData: HourlyDataPoint[] = useMemo(() => {
    const hourlyCounts = new Array(25).fill(0);
    const attempts = appStats?.openAttempts || [];
    const now = Date.now();
    const todayStart = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()).getTime();
    const cutoff7d = now - 7 * 24 * 60 * 60 * 1000;

    attempts.forEach((ts) => {
      if (typeof ts === 'number') {
        let include = false;
        if (period === 'today' && ts >= todayStart && ts <= now) include = true;
        else if (period === '7days' && ts >= cutoff7d && ts <= now) include = true;
        else if (period === 'all' && ts <= now) include = true;

        if (include) {
          const h = new Date(ts).getHours();
          if (h >= 0 && h <= 23) hourlyCounts[h]++;
        }
      }
    });

    if (period === 'all') {
      const oldestAttempt = attempts.length > 0 ? attempts[0] : Number.MAX_SAFE_INTEGER;
      interventionEvents.forEach((e) => {
        if (
          e.packageName === packageName &&
          e.timestamp < oldestAttempt &&
          (e.result === 'CLOSED' || e.result === 'PASSED' || e.result === 'CANCELLED')
        ) {
          const h = new Date(e.timestamp).getHours();
          if (h >= 0 && h <= 23) hourlyCounts[h]++;
        }
      });
    }

    return hourlyCounts.map((count, hour) => ({
      hour,
      openings: count,
    }));
  }, [appStats, interventionEvents, packageName, period]);

  // Individual opening session dots for the graph (white = resisted, grey-ish = not resisted)
  const chartSessions: ChartSessionDot[] = useMemo(() => {
    const now = Date.now();
    const todayStart = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()).getTime();
    const cutoff7d = now - 7 * 24 * 60 * 60 * 1000;

    return interventionEvents
      .filter((e) => {
        if (e.packageName !== packageName) return false;
        if (period === 'today' && (e.timestamp < todayStart || e.timestamp > now)) return false;
        if (period === '7days' && (e.timestamp < cutoff7d || e.timestamp > now)) return false;
        if (period === 'all' && e.timestamp > now) return false;
        return e.result === 'CLOSED' || e.dismissed || e.result === 'PASSED' || (e.continued && e.result !== 'EXTENDED');
      })
      .map((e) => ({
        id: e.id,
        timestamp: e.timestamp,
        resisted: Boolean(e.dismissed || e.result === 'CLOSED'),
      }));
  }, [interventionEvents, packageName, period]);

  // Opening reasons breakdown
  const reasons = useMemo(() => {
    const counts: Record<string, number> = {};

    interventionEvents
      .filter((e) => e.packageName === packageName && e.reason && e.reason.trim())
      .forEach((e) => {
        const label = e.reason!.trim();
        counts[label] = (counts[label] ?? 0) + 1;
      });

    const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    const sum = entries.reduce((acc, [, c]) => acc + c, 0);
    if (sum === 0) return [];

    return entries.map(([label, count]) => ({
      label,
      percent: Math.round((count / sum) * 100),
    }));
  }, [interventionEvents, packageName]);

  const currentDurationMinutes = getAppDuration(packageName);
  const currentAntiScrollCount = getAppAntiScroll(packageName);
  const currentFocusSchedule = getAppFocusSchedule(packageName);
  const currentSleepConfig = getAppSleepConfig(packageName);

  const weaknessAnalysis = useMemo(() => {
    const now = Date.now();
    const todayStart = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()).getTime();
    const cutoff7d = now - 7 * 24 * 60 * 60 * 1000;
    const periodCutoffMs = period === 'today' ? todayStart : period === '7days' ? cutoff7d : 0;

    return analyzeAppWeakness({
      packageName,
      appName,
      events: interventionEvents,
      appStats,
      currentPauseSeconds: breathingSeconds,
      currentDurationMinutes,
      currentPassLimit: dailyLimit,
      currentAntiScrollCount,
      currentFocusSchedule,
      currentSleepConfig,
      periodCutoffMs,
    });
  }, [
    packageName,
    appName,
    interventionEvents,
    appStats,
    breathingSeconds,
    currentDurationMinutes,
    dailyLimit,
    currentAntiScrollCount,
    currentFocusSchedule,
    currentSleepConfig,
    period,
    _perAppDurations,
    _perAppAntiScroll,
    _perAppFocusSchedule,
    _perAppSleepConfig,
  ]);

  const handleApplyAnalysis = () => {
    if (!weaknessAnalysis.action) return;
    applyRecommendedAction(packageName, weaknessAnalysis.action, {
      updateSettings,
      updateAppFocusSchedule,
      updateAppSleepConfig,
      setAppDuration,
      setAppAntiScroll,
      setAppPassLimit,
    });
    setAppliedHint(true);
  };

  return (
    <View style={styles.rootContainer}>
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />

      <CalmSpreadView style={styles.container}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingTop: Math.max(insets.top, 24), paddingBottom: insets.bottom + 48 },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {/* Header: Back arrow, App Name, Period pill */}
          <View style={styles.headerRow}>
            <TouchableOpacity
              style={styles.backButton}
              activeOpacity={0.7}
              onPress={() => {
                if (router.canGoBack()) {
                  router.back();
                } else {
                  router.replace('/(tabs)');
                }
              }}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Back to App Info"
            >
              <Svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <Path
                  d="M19 12H5M5 12L12 19M5 12L12 5"
                  stroke="#FCFBFD"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            </TouchableOpacity>

            <View style={styles.headerTitleWrap}>
              <Text style={styles.headerTitle} numberOfLines={1}>
                {appName}
              </Text>
            </View>

            {/* Period selector pill (Toggle spring physics) */}
            <SquishyPeriodPill period={period} onChange={setPeriod} />
          </View>

          {/* 1. Openings Every Day Chart */}
          <View style={styles.chartWrapper}>
            <VoidChartCard
              title={"Openings During\nDay"}
              data={chartData}
              sessions={chartSessions}
            />
          </View>

          {/* 2. In-App Smart Analysis */}
          <View style={styles.analysisCard}>
            <Text style={styles.sectionTitle}>In-app analysis</Text>
            <Text style={styles.analysisHeadline}>{weaknessAnalysis.headline}</Text>
            <Text style={styles.analysisBody}>{weaknessAnalysis.diagnosis}</Text>

            {weaknessAnalysis.action && (
              <TouchableOpacity
                style={[styles.analysisApplyBtn, appliedHint && styles.analysisApplyBtnDone]}
                activeOpacity={0.8}
                onPress={handleApplyAnalysis}
                accessibilityRole="button"
                accessibilityLabel={weaknessAnalysis.action.label}
              >
                <Text style={[styles.analysisApplyText, appliedHint && styles.analysisApplyTextDone]}>
                  {appliedHint ? 'Adjustment applied' : weaknessAnalysis.action.label}
                </Text>
              </TouchableOpacity>
            )}
          </View>

          {/* 3. Section: Opening Reasons */}
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Opening Reasons</Text>
            {reasons.length > 0 ? (
              <View style={styles.reasonsList}>
                {reasons.map((r) => (
                  <View key={r.label} style={styles.reasonRow}>
                    <View style={styles.reasonTopRow}>
                      <Text style={styles.reasonLabel}>{r.label}</Text>
                      <Text style={styles.reasonPercent}>{r.percent}%</Text>
                    </View>
                    <View style={styles.reasonTrack}>
                      <View
                        style={[
                          styles.reasonProgress,
                          { width: `${Math.max(4, Math.min(100, r.percent))}%` },
                        ]}
                      />
                    </View>
                  </View>
                ))}
              </View>
            ) : (
              <Text style={{ color: '#A6A1A1', fontSize: 13 }}>
                No opening reasons recorded yet.
              </Text>
            )}
          </View>

          {/* 4. Section: Sessions Breakdown */}
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Sessions</Text>
            <View style={styles.sessionsGrid}>
              <View style={styles.sessionItem}>
                <Text style={styles.sessionItemLabel}>Total</Text>
                <Text style={styles.sessionItemValue}>{stats.total}</Text>
              </View>

              <View style={styles.sessionDivider} />

              <View style={styles.sessionItem}>
                <Text style={styles.sessionItemLabel}>Mindful opens</Text>
                <Text style={styles.sessionItemValue}>{stats.mindful}</Text>
              </View>

              <View style={styles.sessionDivider} />

              <View style={styles.sessionItem}>
                <Text style={styles.sessionItemLabel}>Time saved</Text>
                <Text style={styles.sessionItemValue}>{stats.timeSaved}</Text>
              </View>
            </View>
          </View>
        </ScrollView>
      </CalmSpreadView>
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    gap: 12,
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.055)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleWrap: {
    flex: 1,
  },
  headerTitle: {
    fontFamily: Design.fonts.semibold,
    fontSize: 20,
    color: '#FCFBFD',
    letterSpacing: -0.4,
  },
  periodPill: {
    position: 'relative',
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 20,
    padding: 3,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.055)',
  },
  periodSlidingBg: {
    position: 'absolute',
    top: 3,
    bottom: 3,
    left: 0,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
  },
  periodOption: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
    zIndex: 1,
  },
  periodOptionText: {
    fontFamily: Design.fonts.medium,
    fontSize: 12,
    color: '#A6A1A1',
  },
  periodOptionTextActive: {
    color: '#FCFBFD',
    fontFamily: Design.fonts.semibold,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    gap: 22,
  },
  chartWrapper: {
    marginHorizontal: -4,
  },
  analysisCard: {
    paddingHorizontal: 2,
    paddingVertical: 4,
    gap: 10,
  },
  analysisHeadline: {
    fontFamily: Design.fonts.semibold,
    fontSize: 15,
    color: '#FCFBFD',
    letterSpacing: -0.2,
  },
  analysisBody: {
    fontFamily: Design.fonts.regular,
    fontSize: 13.5,
    color: '#A6A1A1',
    lineHeight: 19,
  },
  analysisApplyBtn: {
    marginTop: 4,
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: '#FCFBFD',
    alignItems: 'center',
    justifyContent: 'center',
  },
  analysisApplyBtnDone: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  analysisApplyText: {
    fontFamily: Design.fonts.semibold,
    fontSize: 13.5,
    color: '#080707',
  },
  analysisApplyTextDone: {
    color: '#FCFBFD',
  },
  sectionCard: {
    paddingHorizontal: 2,
    paddingVertical: 4,
    gap: 14,
  },
  sectionTitle: {
    fontFamily: Design.fonts.semibold,
    fontSize: 17,
    color: '#FCFBFD',
    letterSpacing: -0.3,
  },
  reasonsList: {
    gap: 12,
  },
  reasonRow: {
    gap: 6,
  },
  reasonTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  reasonLabel: {
    fontFamily: Design.fonts.regular,
    fontSize: 14,
    color: '#A6A1A1',
  },
  reasonPercent: {
    fontFamily: Design.fonts.semibold,
    fontSize: 14,
    color: '#FCFBFD',
  },
  reasonTrack: {
    height: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 3,
    overflow: 'hidden',
  },
  reasonProgress: {
    height: '100%',
    backgroundColor: '#8FA0FF',
    borderRadius: 3,
  },
  sessionsGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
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
});

