import { InterventionEvent } from '../types/interventionEvent';
import { AppStats, PerAppScheduleConfig } from '../types/void';

export type WeaknessPattern =
  | 'PEAK_WINDOW_URGE'
  | 'REFLEXIVE_LOOP'
  | 'LATE_NIGHT_DRIFT'
  | 'SESSION_CREEP'
  | 'HIGH_FREQUENCY'
  | 'STRONG_CONTROL';

export type RecommendedAction =
  | {
      type: 'BOOST_PAUSE_AND_SHIELD';
      label: string;
      targetPauseSeconds: number;
      scheduleStartHour: number;
      scheduleStartMinute: number;
      scheduleEndHour: number;
      scheduleEndMinute: number;
    }
  | {
      type: 'BOOST_PAUSE';
      label: string;
      targetPauseSeconds: number;
    }
  | {
      type: 'ENABLE_SLEEP_SHIELD';
      label: string;
      sleepStartHour: number;
      sleepStartMinute: number;
      sleepEndHour: number;
      sleepEndMinute: number;
      targetPauseSeconds?: number;
    }
  | {
      type: 'TIGHTEN_SESSION_AND_ANTISCROLL';
      label: string;
      targetDurationMinutes: number;
      targetAntiScrollCount: number;
    }
  | {
      type: 'LOWER_PASS_LIMIT';
      label: string;
      targetPassLimit: number;
      targetPauseSeconds?: number;
    };

export interface AppWeaknessContext {
  packageName: string;
  appName: string;
  events: InterventionEvent[];
  appStats?: AppStats;
  currentPauseSeconds: number;
  currentDurationMinutes: number;
  currentPassLimit: number;
  currentAntiScrollCount: number;
  currentFocusSchedule: Required<PerAppScheduleConfig>;
  currentSleepConfig: {
    enabled: boolean;
    startHour: number;
    startMinute: number;
    endHour: number;
    endMinute: number;
  };
  periodCutoffMs?: number;
}

export interface AppWeaknessAnalysis {
  pattern: WeaknessPattern;
  badgeText: string;
  headline: string;
  diagnosis: string;
  advice: string;
  peakWindowLabel: string | null;
  peakHour: number | null;
  peakSharePercent: number;
  topReason: string | null;
  resistRatePercent: number;
  totalAttempts: number;
  action: RecommendedAction | null;
}

function formatClock(hour: number, minute: number): string {
  const h = ((hour % 24) + 24) % 24;
  const m = ((minute % 60) + 60) % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function buildPeakWindowFromHour(peakHour: number): {
  startHour: number;
  startMinute: number;
  endHour: number;
  endMinute: number;
  label: string;
} {
  // Center a 90-minute protection window around the peak hour (e.g. 13:00 -> 12:30 - 14:00)
  const startTotalMins = ((peakHour * 60 - 30) + 24 * 60) % (24 * 60);
  const endTotalMins = (peakHour * 60 + 60) % (24 * 60);
  const startHour = Math.floor(startTotalMins / 60);
  const startMinute = startTotalMins % 60;
  const endHour = Math.floor(endTotalMins / 60);
  const endMinute = endTotalMins % 60;
  return {
    startHour,
    startMinute,
    endHour,
    endMinute,
    label: `${formatClock(startHour, startMinute)}–${formatClock(endHour, endMinute)}`,
  };
}

function describeTimeOfDay(hour: number): string {
  if (hour >= 22 || hour < 5) return 'late at night';
  if (hour >= 5 && hour < 11) return 'in the morning';
  if (hour >= 11 && hour < 14) return 'around midday';
  if (hour >= 14 && hour < 18) return 'in the afternoon';
  return 'in the evening';
}

function isHourCoveredBySchedule(hour: number, startHour: number, endHour: number): boolean {
  if (startHour <= endHour) {
    return hour >= startHour && hour < endHour;
  }
  return hour >= startHour || hour < endHour;
}

export function analyzeAppWeakness(ctx: AppWeaknessContext): AppWeaknessAnalysis {
  const {
    packageName,
    appName,
    events,
    appStats,
    currentPauseSeconds,
    currentDurationMinutes,
    currentPassLimit,
    currentAntiScrollCount,
    currentFocusSchedule,
    currentSleepConfig,
    periodCutoffMs = 0,
  } = ctx;

  const pkgEvents = events.filter(
    (e) => e.packageName === packageName && e.timestamp >= periodCutoffMs,
  );

  // Collect all timestamps of attempts (preferring openAttempts, supplemented by events)
  const attemptTimestamps = (appStats?.openAttempts ?? []).filter((ts) => ts >= periodCutoffMs);
  const eventTimestamps = pkgEvents.map((e) => e.timestamp);
  const allTimestamps = attemptTimestamps.length >= eventTimestamps.length
    ? attemptTimestamps
    : eventTimestamps;

  const passedEvents = pkgEvents.filter(
    (e) => e.result === 'PASSED' || (e.passRequested && e.result !== 'EXTENDED') || e.continued,
  );
  const resistedEvents = pkgEvents.filter((e) => e.result === 'CLOSED' || e.dismissed);

  const passedCount = passedEvents.length > 0 ? passedEvents.length : (periodCutoffMs === 0 ? (appStats?.passedCount ?? 0) : 0);
  const resistedCount = resistedEvents.length > 0 ? resistedEvents.length : (periodCutoffMs === 0 ? (appStats?.preventedCount ?? 0) : 0);
  const totalAttempts = Math.max(allTimestamps.length, passedCount + resistedCount);
  const resistRatePercent =
    passedCount + resistedCount > 0
      ? Math.round((resistedCount / (passedCount + resistedCount)) * 100)
      : 0;

  // 1. Hourly distribution (weight unmindful/passed events higher if available)
  const hourWeights = new Array<number>(24).fill(0);
  const hourRawCounts = new Array<number>(24).fill(0);

  if (passedEvents.length > 0) {
    for (const e of passedEvents) {
      const h = new Date(e.timestamp).getHours();
      hourWeights[h] += 2;
      hourRawCounts[h] += 1;
    }
    for (const ts of allTimestamps) {
      const h = new Date(ts).getHours();
      hourWeights[h] += 1;
      hourRawCounts[h] += 1;
    }
  } else {
    for (const ts of allTimestamps) {
      const h = new Date(ts).getHours();
      hourWeights[h] += 1;
      hourRawCounts[h] += 1;
    }
  }

  let peakHour: number | null = null;
  let maxWeight = 0;
  for (let h = 0; h < 24; h++) {
    if (hourWeights[h] > maxWeight) {
      maxWeight = hourWeights[h];
      peakHour = h;
    }
  }

  const totalRawInHours = hourRawCounts.reduce((acc, c) => acc + c, 0);
  let peakWindowLabel: string | null = null;
  let peakSharePercent = 0;
  let peakWindowBounds: ReturnType<typeof buildPeakWindowFromHour> | null = null;

  if (peakHour !== null && totalRawInHours > 0) {
    peakWindowBounds = buildPeakWindowFromHour(peakHour);
    peakWindowLabel = peakWindowBounds.label;
    const prevHour = (peakHour + 23) % 24;
    const nextHour = (peakHour + 1) % 24;
    const clusterCount = hourRawCounts[peakHour] + Math.round((hourRawCounts[prevHour] + hourRawCounts[nextHour]) * 0.5);
    peakSharePercent = Math.min(100, Math.round((clusterCount / totalRawInHours) * 100));
  }

  // 2. Behavioral signals: reflexive loops, extensions, top reason
  const sortedTimestamps = [...allTimestamps].sort((a, b) => a - b);
  let rapidReopens = 0;
  for (let i = 1; i < sortedTimestamps.length; i++) {
    if (sortedTimestamps[i] - sortedTimestamps[i - 1] <= 5 * 60 * 1000) {
      rapidReopens++;
    }
  }

  const reflexiveEvents = pkgEvents.filter(
    (e) => e.behaviorType === 'LIKELY_AUTOMATIC' || e.behaviorType === 'REPEATED_CHECK',
  ).length;
  const extendedEvents = pkgEvents.filter((e) => e.passExtendedCount > 0 || e.result === 'EXTENDED').length;

  const reasonCounts: Record<string, number> = {};
  for (const e of pkgEvents) {
    const r = e.reason?.trim();
    if (r) {
      reasonCounts[r] = (reasonCounts[r] ?? 0) + 1;
    }
  }
  const topReasonEntry = Object.entries(reasonCounts).sort((a, b) => b[1] - a[1])[0];
  const topReason = topReasonEntry ? topReasonEntry[0] : null;

  // Empty / minimal data state
  if (totalAttempts < 2) {
    return {
      pattern: 'STRONG_CONTROL',
      badgeText: 'Baseline',
      headline: `Learning your ${appName} rhythm`,
      diagnosis: `Not enough ${appName} sessions yet to pinpoint a vulnerability window. Void is tracking when and why urges happen.`,
      advice: `Keep your ${currentPauseSeconds}s pause active — Void will surface targeted adjustments once a pattern emerges.`,
      peakWindowLabel: null,
      peakHour: null,
      peakSharePercent: 0,
      topReason,
      resistRatePercent,
      totalAttempts,
      action: null,
    };
  }

  const reasonPhrase = topReason ? ` (often triggered by "${topReason}")` : '';

  // 3. Decision tree: pick the most impactful personalized diagnosis & adjustable fix

  // A. Late-night drift (peak between 22:00 and 04:00)
  if (
    peakHour !== null &&
    (peakHour >= 22 || peakHour < 4) &&
    (!currentSleepConfig.enabled || !isHourCoveredBySchedule(peakHour, currentSleepConfig.startHour, currentSleepConfig.endHour))
  ) {
    const targetPause = currentPauseSeconds < 8 ? Math.min(12, Math.max(currentPauseSeconds + 5, 8)) : currentPauseSeconds;
    const sleepStartHour = peakHour >= 22 ? Math.min(peakHour, 23) : 22;
    const sleepEndHour = 7;
    return {
      pattern: 'LATE_NIGHT_DRIFT',
      badgeText: `Night peak · ${peakWindowLabel}`,
      headline: `Late-night vulnerability ${describeTimeOfDay(peakHour)}`,
      diagnosis: `${peakSharePercent}% of your ${appName} activity clusters around ${formatClock(peakHour, 0)}${reasonPhrase}, when willpower is lowest.`,
      advice:
        targetPause > currentPauseSeconds
          ? `Enable Sleep Shield (${formatClock(sleepStartHour, 0)}–${formatClock(sleepEndHour, 0)}) for ${appName} and raise your pause from ${currentPauseSeconds}s to ${targetPause}s.`
          : `Enable Sleep Shield (${formatClock(sleepStartHour, 0)}–${formatClock(sleepEndHour, 0)}) for ${appName} to block late-night loops.`,
      peakWindowLabel,
      peakHour,
      peakSharePercent,
      topReason,
      resistRatePercent,
      totalAttempts,
      action: {
        type: 'ENABLE_SLEEP_SHIELD',
        label: targetPause > currentPauseSeconds ? `Shield nights & set ${targetPause}s pause` : 'Enable Sleep Shield',
        sleepStartHour,
        sleepStartMinute: 0,
        sleepEndHour,
        sleepEndMinute: 0,
        targetPauseSeconds: targetPause > currentPauseSeconds ? targetPause : undefined,
      },
    };
  }

  // B. Session creep (user extends passes or stays long once inside)
  if (extendedEvents >= 2 || (passedCount >= 3 && currentDurationMinutes > 4 && extendedEvents >= 1)) {
    const targetDuration = Math.max(2, Math.min(currentDurationMinutes - 2, 3));
    const targetAntiScroll = Math.max(3, Math.min(currentAntiScrollCount - 2, 4));
    return {
      pattern: 'SESSION_CREEP',
      badgeText: 'Session creep',
      headline: `Sessions run past their intent`,
      diagnosis: `You extended ${appName} passes ${extendedEvents}x${peakWindowLabel ? ` with most opens around ${peakWindowLabel}` : ''}${reasonPhrase}.`,
      advice: `Shorten ${appName} passes from ${currentDurationMinutes}m to ${targetDuration}m and set Anti-Scroll to ${targetAntiScroll} scrolls to cut off infinite feeds.`,
      peakWindowLabel,
      peakHour,
      peakSharePercent,
      topReason,
      resistRatePercent,
      totalAttempts,
      action: {
        type: 'TIGHTEN_SESSION_AND_ANTISCROLL',
        label: `Set ${targetDuration}m pass & ${targetAntiScroll} scrolls`,
        targetDurationMinutes: targetDuration,
        targetAntiScrollCount: targetAntiScroll,
      },
    };
  }

  // C. Clear peak window + short pause or low resist rate (the classic "13:00 -> 12:30-14:00, 3s -> 8s" case)
  if (
    peakHour !== null &&
    peakWindowBounds &&
    peakSharePercent >= 25 &&
    (currentPauseSeconds < 10 || !currentFocusSchedule.enabled || resistRatePercent < 65)
  ) {
    const targetPause = Math.min(15, Math.max(currentPauseSeconds + 5, 8));
    const needsSchedule =
      !currentFocusSchedule.enabled ||
      !isHourCoveredBySchedule(peakHour, currentFocusSchedule.startHour, currentFocusSchedule.endHour);

    return {
      pattern: 'PEAK_WINDOW_URGE',
      badgeText: `Peak ${peakWindowBounds.label}`,
      headline: `Most vulnerable ${describeTimeOfDay(peakHour)}`,
      diagnosis: `${peakSharePercent}% of your ${appName} opens cluster around ${formatClock(peakHour, 0)} (${peakWindowBounds.label})${reasonPhrase}. Your ${currentPauseSeconds}s pause is easy to auto-tap through.`,
      advice: needsSchedule
        ? `Increase your pause from ${currentPauseSeconds}s to ${targetPause}s and shield ${peakWindowBounds.label} on ${appName} to break the peak-hour habit.`
        : `Increase your pause from ${currentPauseSeconds}s to ${targetPause}s so the ${peakWindowBounds.label} urge has time to fade.`,
      peakWindowLabel: peakWindowBounds.label,
      peakHour,
      peakSharePercent,
      topReason,
      resistRatePercent,
      totalAttempts,
      action: needsSchedule
        ? {
            type: 'BOOST_PAUSE_AND_SHIELD',
            label: `Set ${targetPause}s pause & shield ${peakWindowBounds.label}`,
            targetPauseSeconds: targetPause,
            scheduleStartHour: peakWindowBounds.startHour,
            scheduleStartMinute: peakWindowBounds.startMinute,
            scheduleEndHour: peakWindowBounds.endHour,
            scheduleEndMinute: peakWindowBounds.endMinute,
          }
        : {
            type: 'BOOST_PAUSE',
            label: `Increase pause to ${targetPause}s`,
            targetPauseSeconds: targetPause,
          },
    };
  }

  // D. Reflexive / automatic reopen loop
  if (rapidReopens >= 2 || reflexiveEvents >= 2) {
    const targetPause = Math.min(15, Math.max(currentPauseSeconds + 4, 8));
    if (currentPauseSeconds < 10) {
      return {
        pattern: 'REFLEXIVE_LOOP',
        badgeText: 'Reflexive loop',
        headline: `Quick repeat opens detected`,
        diagnosis: `${Math.max(rapidReopens, reflexiveEvents)} rapid reopens on ${appName}${reasonPhrase} point to muscle-memory checking rather than deliberate use.`,
        advice: `Stretch your pause from ${currentPauseSeconds}s to ${targetPause}s to create enough friction for your conscious brain to catch up.`,
        peakWindowLabel,
        peakHour,
        peakSharePercent,
        topReason,
        resistRatePercent,
        totalAttempts,
        action: {
          type: 'BOOST_PAUSE',
          label: `Increase pause to ${targetPause}s`,
          targetPauseSeconds: targetPause,
        },
      };
    }

    const targetLimit = Math.max(2, Math.min(currentPassLimit - 2, 5));
    return {
      pattern: 'REFLEXIVE_LOOP',
      badgeText: 'Reflexive loop',
      headline: `Frequent habit-driven checks`,
      diagnosis: `You are reopening ${appName} in quick bursts${peakWindowLabel ? ` around ${peakWindowLabel}` : ''}${reasonPhrase}.`,
      advice: `Lower daily passes from ${currentPassLimit} to ${targetLimit} so each open feels deliberate.`,
      peakWindowLabel,
      peakHour,
      peakSharePercent,
      topReason,
      resistRatePercent,
      totalAttempts,
      action: {
        type: 'LOWER_PASS_LIMIT',
        label: `Cap passes at ${targetLimit}/day`,
        targetPassLimit: targetLimit,
      },
    };
  }

  // E. High pass volume / low resist rate without a narrow peak
  if (passedCount >= 3 && resistRatePercent < 55) {
    const targetLimit = Math.max(2, Math.min(currentPassLimit - 2, Math.max(2, passedCount - 1)));
    const targetPause = currentPauseSeconds < 8 ? Math.min(12, currentPauseSeconds + 4) : currentPauseSeconds;
    return {
      pattern: 'HIGH_FREQUENCY',
      badgeText: `${resistRatePercent}% resisted`,
      headline: `Urges are slipping through`,
      diagnosis: `Only ${resistRatePercent}% of ${appName} attempts were resisted${reasonPhrase}. Current friction isn't slowing you down enough.`,
      advice:
        targetPause > currentPauseSeconds
          ? `Cap daily passes at ${targetLimit} and raise your pause from ${currentPauseSeconds}s to ${targetPause}s.`
          : `Cap daily passes at ${targetLimit} to protect your focus budget.`,
      peakWindowLabel,
      peakHour,
      peakSharePercent,
      topReason,
      resistRatePercent,
      totalAttempts,
      action: {
        type: 'LOWER_PASS_LIMIT',
        label: targetPause > currentPauseSeconds ? `Cap at ${targetLimit} passes & ${targetPause}s pause` : `Cap passes at ${targetLimit}/day`,
        targetPassLimit: targetLimit,
        targetPauseSeconds: targetPause > currentPauseSeconds ? targetPause : undefined,
      },
    };
  }

  // F. Strong control
  return {
    pattern: 'STRONG_CONTROL',
    badgeText: `${resistRatePercent}% resisted`,
    headline: `Strong control over ${appName}`,
    diagnosis: `You resisted ${resistRatePercent}% of ${appName} attempts${peakWindowLabel ? `, with most activity around ${peakWindowLabel}` : ''}.`,
    advice: `Your ${currentPauseSeconds}s pause and ${currentPassLimit}-pass limit are working well. No urgent changes needed.`,
    peakWindowLabel,
    peakHour,
    peakSharePercent,
    topReason,
    resistRatePercent,
    totalAttempts,
    action: null,
  };
}

export interface ActionExecutor {
  updateSettings: (patch: { breathingSeconds?: number }) => void;
  updateAppFocusSchedule: (
    appId: string,
    patch: Partial<PerAppScheduleConfig>,
  ) => void;
  updateAppSleepConfig: (
    appId: string,
    patch: Partial<PerAppScheduleConfig>,
  ) => void;
  setAppDuration: (appId: string, minutes: number) => void;
  setAppAntiScroll: (appId: string, count: number) => void;
  setAppPassLimit: (appId: string, limit: number) => void;
}

export function applyRecommendedAction(
  packageName: string,
  action: RecommendedAction,
  executor: ActionExecutor,
): void {
  switch (action.type) {
    case 'BOOST_PAUSE_AND_SHIELD':
      executor.updateSettings({ breathingSeconds: action.targetPauseSeconds });
      executor.updateAppFocusSchedule(packageName, {
        enabled: true,
        startHour: action.scheduleStartHour,
        startMinute: action.scheduleStartMinute,
        endHour: action.scheduleEndHour,
        endMinute: action.scheduleEndMinute,
      });
      break;
    case 'BOOST_PAUSE':
      executor.updateSettings({ breathingSeconds: action.targetPauseSeconds });
      break;
    case 'ENABLE_SLEEP_SHIELD':
      executor.updateAppSleepConfig(packageName, {
        enabled: true,
        startHour: action.sleepStartHour,
        startMinute: action.sleepStartMinute,
        endHour: action.sleepEndHour,
        endMinute: action.sleepEndMinute,
      });
      if (typeof action.targetPauseSeconds === 'number') {
        executor.updateSettings({ breathingSeconds: action.targetPauseSeconds });
      }
      break;
    case 'TIGHTEN_SESSION_AND_ANTISCROLL':
      executor.setAppDuration(packageName, action.targetDurationMinutes);
      executor.setAppAntiScroll(packageName, action.targetAntiScrollCount);
      break;
    case 'LOWER_PASS_LIMIT':
      executor.setAppPassLimit(packageName, action.targetPassLimit);
      if (typeof action.targetPauseSeconds === 'number') {
        executor.updateSettings({ breathingSeconds: action.targetPauseSeconds });
      }
      break;
  }
}
