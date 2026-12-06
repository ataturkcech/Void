import { InterventionEvent } from '../types/interventionEvent';
import { AppStats, InstalledApp, formatDuration, getAppCategory, CATEGORY_REALISTIC_MINUTES } from '../types/void';

export interface TopTemptation {
  app: InstalledApp;
  totalAttempts: number;
  interruptedAttempts: number;
  likelyAutomaticCount: number;
  intentionalCount: number;
  passCount: number;
  estimatedTimeAvoidedMinutes: number;
  estimatedTimeAvoidedFormatted: string;
  mostActiveTimeRange: string | null;
  hasEnoughData: boolean;
}

export interface MetricComparison {
  current: number;
  previous: number;
  percentageChange: number | null; // null if previous is 0
  formattedChange: string;
  isImprovement: boolean;
}

export interface WeeklyComparison {
  openingAttempts: MetricComparison;
  estimatedTimeAvoided: MetricComparison;
  intentionalSessions: MetricComparison;
  hasEnoughData: boolean;
}

export interface BehaviorInsight {
  id: string;
  title: string;
  description: string;
  type: 'time_window' | 'trend' | 'pattern';
  icon: string;
}

export interface IntentionBreakdownItem {
  reason: string;
  count: number;
  percentage: number;
  resistedCount: number;
  passedCount: number;
}

export class StatisticsRepository {
  /**
   * Calculates total intercepted opening attempts.
   */
  public static getTotalAttempts(
    events: InterventionEvent[],
    statsByApp?: Record<string, AppStats>
  ): number {
    if (events && events.length > 0) {
      return events.length;
    }
    if (statsByApp) {
      return Object.values(statsByApp).reduce(
        (sum, s) => sum + (s.preventedCount + s.passedCount),
        0
      );
    }
    return 0;
  }

  /**
   * Calculates total resisted/abandoned attempts (where the user closed the app upon intervention).
   */
  public static getResistedAttempts(
    events: InterventionEvent[],
    statsByApp?: Record<string, AppStats>
  ): number {
    if (events && events.length > 0) {
      return events.filter((e) => e.dismissed || e.result === 'CLOSED').length;
    }
    if (statsByApp) {
      return Object.values(statsByApp).reduce((sum, s) => sum + s.preventedCount, 0);
    }
    return 0;
  }

  /**
   * Calculates total passes / intentional sessions started.
   */
  public static getPassCount(
    events: InterventionEvent[],
    statsByApp?: Record<string, AppStats>
  ): number {
    if (events && events.length > 0) {
      return events.filter((e) => e.continued || e.passRequested || e.result === 'PASSED').length;
    }
    if (statsByApp) {
      return Object.values(statsByApp).reduce((sum, s) => sum + s.passedCount, 0);
    }
    return 0;
  }

  /**
   * Calculates Estimated Time Avoided.
   * Automated and realistic based on per-app categories, with fallback to avgSessionMinutes.
   */
  public static getEstimatedTimeAvoided(
    events: InterventionEvent[],
    avgSessionMinutes?: number,
    statsByApp?: Record<string, AppStats>
  ): { minutes: number; formatted: string; subtitle: string } {
    const resisted = this.getResistedAttempts(events, statsByApp);
    if (resisted <= 0) {
      return {
        minutes: 0,
        formatted: '0m',
        subtitle: 'Automated realistic estimate based on app categories.',
      };
    }

    let calculatedMinutes = 0;
    if (statsByApp && Object.keys(statsByApp).length > 0) {
      for (const [pkg, s] of Object.entries(statsByApp)) {
        if (s.preventedCount > 0) {
          const cat = getAppCategory(pkg);
          const perSession = CATEGORY_REALISTIC_MINUTES[cat] ?? 8;
          calculatedMinutes += s.preventedCount * perSession;
        }
      }
    }

    if (calculatedMinutes === 0 && events && events.length > 0 && !avgSessionMinutes) {
      for (const e of events) {
        if (e.dismissed || e.result === 'CLOSED') {
          const cat = getAppCategory(e.packageName);
          const perSession = CATEGORY_REALISTIC_MINUTES[cat] ?? 8;
          calculatedMinutes += perSession;
        }
      }
    }

    const minutes = calculatedMinutes > 0
      ? calculatedMinutes
      : Math.max(0, resisted * Math.max(1, avgSessionMinutes || 8));

    return {
      minutes,
      formatted: formatDuration(minutes),
      subtitle: 'Automated realistic estimate based on app categories.',
    };
  }

  /**
   * Calculates Resist Rate.
   * resistRate = abandoned/interrupted openings / total intercepted openings
   */
  public static getResistRate(
    events: InterventionEvent[],
    statsByApp?: Record<string, AppStats>
  ): { rate: number | null; percentageString: string; subtitle: string; totalIntercepted: number; resisted: number } {
    const totalIntercepted = this.getTotalAttempts(events, statsByApp);
    const resisted = this.getResistedAttempts(events, statsByApp);

    if (totalIntercepted <= 0) {
      return {
        rate: null,
        percentageString: '--',
        subtitle: 'No intercepted openings recorded yet.',
        totalIntercepted: 0,
        resisted: 0,
      };
    }

    const rate = Math.min(1, Math.max(0, resisted / totalIntercepted));
    const percentage = Math.round(rate * 100);

    return {
      rate,
      percentageString: `${percentage}%`,
      subtitle: `${resisted} of ${totalIntercepted} interrupted openings were abandoned.`,
      totalIntercepted,
      resisted,
    };
  }

  /**
   * Calculates Top Temptations per app.
   */
  public static getTopTemptations(
    events: InterventionEvent[],
    installedApps: InstalledApp[],
    avgSessionMinutes: number,
    statsByApp?: Record<string, AppStats>,
    selectedAppIds?: string[]
  ): TopTemptation[] {
    const validAvg = Math.max(1, avgSessionMinutes || 8);
    const appMap = new Map<string, InstalledApp>();
    installedApps.forEach((app) => appMap.set(app.packageName, app));

    // Gather all package names from events, statsByApp, and installedApps
    const packageNames = new Set<string>();
    events.forEach((e) => packageNames.add(e.packageName));
    if (statsByApp) {
      Object.keys(statsByApp).forEach((pkg) => packageNames.add(pkg));
    }

    const results: TopTemptation[] = [];

    for (const pkg of packageNames) {
      if (selectedAppIds && !selectedAppIds.includes(pkg)) {
        continue;
      }

      const app = appMap.get(pkg) || {
        packageName: pkg,
        appName: this.prettifyPackageName(pkg),
        isSystemApp: false,
      };

      const pkgEvents = events.filter((e) => e.packageName === pkg);
      const appStat = statsByApp ? statsByApp[pkg] : undefined;

      const totalAttempts = pkgEvents.length > 0
        ? pkgEvents.length
        : (appStat ? appStat.preventedCount + appStat.passedCount : 0);

      const interruptedAttempts = pkgEvents.length > 0
        ? pkgEvents.filter((e) => e.dismissed || e.result === 'CLOSED').length
        : (appStat ? appStat.preventedCount : 0);

      const likelyAutomaticCount = pkgEvents.filter((e) => e.behaviorType === 'LIKELY_AUTOMATIC').length;
      const intentionalCount = pkgEvents.filter((e) => e.behaviorType === 'INTENTIONAL' || e.behaviorType === 'PASS_USAGE').length;
      const passCount = pkgEvents.length > 0
        ? pkgEvents.filter((e) => e.passRequested || e.result === 'PASSED').length
        : (appStat ? appStat.passedCount : 0);

      const estMinutes = interruptedAttempts * validAvg;
      const hasEnoughData = totalAttempts >= 3;

      // Find peak 2-hour window if enough events exist
      let mostActiveTimeRange: string | null = null;
      if (pkgEvents.length >= 3) {
        mostActiveTimeRange = this.calculatePeakTimeRange(pkgEvents);
      }

      results.push({
        app,
        totalAttempts,
        interruptedAttempts,
        likelyAutomaticCount,
        intentionalCount,
        passCount,
        estimatedTimeAvoidedMinutes: estMinutes,
        estimatedTimeAvoidedFormatted: formatDuration(estMinutes),
        mostActiveTimeRange,
        hasEnoughData,
      });
    }

    return results.sort((a, b) => b.totalAttempts - a.totalAttempts);
  }

  /**
   * Compares the last 7 days with the prior 7 days (7 to 14 days ago).
   */
  public static getWeeklyComparison(
    events: InterventionEvent[],
    avgSessionMinutes: number,
    now: number = Date.now()
  ): WeeklyComparison {
    const oneWeekMs = 7 * 24 * 60 * 60 * 1000;
    const currentStart = now - oneWeekMs;
    const previousStart = now - 2 * oneWeekMs;

    const currentEvents = events.filter((e) => e.timestamp >= currentStart && e.timestamp <= now);
    const previousEvents = events.filter((e) => e.timestamp >= previousStart && e.timestamp < currentStart);

    const hasEnoughData = currentEvents.length > 0 || previousEvents.length > 0;

    const compareMetric = (curr: number, prev: number, lowerIsBetter: boolean): MetricComparison => {
      if (prev === 0) {
        return {
          current: curr,
          previous: prev,
          percentageChange: null,
          formattedChange: curr > 0 ? `+${curr}` : '0',
          isImprovement: lowerIsBetter ? curr <= prev : curr >= prev,
        };
      }
      const changePct = Math.round(((curr - prev) / prev) * 100);
      const isImprovement = lowerIsBetter ? changePct <= 0 : changePct >= 0;
      const symbol = changePct > 0 ? '↑' : changePct < 0 ? '↓' : '';
      return {
        current: curr,
        previous: prev,
        percentageChange: changePct,
        formattedChange: `${symbol} ${Math.abs(changePct)}%`,
        isImprovement,
      };
    };

    const currAttempts = currentEvents.length;
    const prevAttempts = previousEvents.length;

    const currResisted = currentEvents.filter((e) => e.dismissed || e.result === 'CLOSED').length;
    const prevResisted = previousEvents.filter((e) => e.dismissed || e.result === 'CLOSED').length;
    const currAvoidedMin = currResisted * avgSessionMinutes;
    const prevAvoidedMin = prevResisted * avgSessionMinutes;

    const currPasses = currentEvents.filter((e) => e.passRequested || e.result === 'PASSED').length;
    const prevPasses = previousEvents.filter((e) => e.passRequested || e.result === 'PASSED').length;

    return {
      openingAttempts: compareMetric(currAttempts, prevAttempts, true),
      estimatedTimeAvoided: compareMetric(currAvoidedMin, prevAvoidedMin, false),
      intentionalSessions: compareMetric(currPasses, prevPasses, true),
      hasEnoughData,
    };
  }

  /**
   * Derives data-backed insights from actual stored events.
   */
  public static getBehaviorInsights(
    events: InterventionEvent[],
    installedApps: InstalledApp[],
    now: number = Date.now()
  ): BehaviorInsight[] {
    const insights: BehaviorInsight[] = [];
    if (!events || events.length < 3) {
      return insights;
    }

    const appMap = new Map<string, string>();
    installedApps.forEach((a) => appMap.set(a.packageName, a.appName));

    // 1. Time-window insight: check if > 40% of openings happen in late evening (21:00 - 23:59)
    const eveningEvents = events.filter((e) => {
      const h = new Date(e.timestamp).getHours();
      return h >= 21 || h < 1;
    });

    if (eveningEvents.length >= 3 && eveningEvents.length / events.length >= 0.35) {
      // Find top evening app
      const eveningAppCounts: Record<string, number> = {};
      eveningEvents.forEach((e) => {
        eveningAppCounts[e.packageName] = (eveningAppCounts[e.packageName] || 0) + 1;
      });
      let topPkg = '';
      let maxCount = 0;
      Object.entries(eveningAppCounts).forEach(([pkg, count]) => {
        if (count > maxCount) {
          maxCount = count;
          topPkg = pkg;
        }
      });

      const appName = appMap.get(topPkg) || this.prettifyPackageName(topPkg);
      insights.push({
        id: 'evening_pattern',
        title: 'Late Night Activity',
        description: `Most of your ${appName} openings happen late in the evening between 21:00 and 01:00.`,
        type: 'time_window',
        icon: 'moon',
      });
    }

    // 2. Weekly trend insight: compare this week vs last week
    const weeklyComp = this.getWeeklyComparison(events, 8, now);
    if (weeklyComp.hasEnoughData && weeklyComp.openingAttempts.percentageChange !== null) {
      const change = weeklyComp.openingAttempts.percentageChange;
      if (change < 0) {
        insights.push({
          id: 'weekly_reduction',
          title: 'Opening Frequency Decreased',
          description: `You opened protected apps ${Math.abs(change)}% fewer times this week compared to last week.`,
          type: 'trend',
          icon: 'trending-down',
        });
      }
    }

    // 3. High resist rate pattern
    const resistData = this.getResistRate(events);
    if (resistData.rate !== null && resistData.rate >= 0.7 && resistData.totalIntercepted >= 5) {
      insights.push({
        id: 'high_resist',
        title: 'Strong Resistance Pattern',
        description: `You've successfully turned away from ${Math.round(resistData.rate * 100)}% of interrupted openings.`,
        type: 'pattern',
        icon: 'shield-check',
      });
    }

    // 4. Reflexive checking habit insight
    const breakdown = this.getIntentionBreakdown(events);
    const justCheckingItem = breakdown.find((b) => b.reason.toLowerCase().includes('just checking'));
    if (justCheckingItem && justCheckingItem.percentage >= 35 && events.length >= 3) {
      insights.push({
        id: 'reflexive_checking',
        title: 'Automatic Checking Habit',
        description: `${justCheckingItem.percentage}% of your app openings are marked as "Just checking" without a clear purpose. Setting a specific goal reduces mindless scrolling.`,
        type: 'pattern',
        icon: 'help-circle',
      });
    }

    return insights;
  }

  /**
   * Aggregates and analyzes what intentions/reasons the user selects when opening apps.
   */
  public static getIntentionBreakdown(
    events: InterventionEvent[],
    packageName?: string
  ): IntentionBreakdownItem[] {
    if (!events || events.length === 0) return [];

    const filtered = packageName
      ? events.filter((e) => e.packageName === packageName && e.reason)
      : events.filter((e) => e.reason);

    if (filtered.length === 0) return [];

    const map = new Map<string, { count: number; resisted: number; passed: number }>();

    filtered.forEach((e) => {
      const reason = (e.reason || '').trim();
      if (!reason) return;
      const current = map.get(reason) || { count: 0, resisted: 0, passed: 0 };
      const isResisted = e.dismissed || e.result === 'CLOSED';
      const isPassed = e.continued || e.passRequested || e.result === 'PASSED';
      map.set(reason, {
        count: current.count + 1,
        resisted: current.resisted + (isResisted ? 1 : 0),
        passed: current.passed + (isPassed ? 1 : 0),
      });
    });

    const totalWithReason = filtered.length;
    const results: IntentionBreakdownItem[] = [];

    map.forEach((val, reason) => {
      const percentage = Math.round((val.count / totalWithReason) * 100);
      results.push({
        reason,
        count: val.count,
        percentage,
        resistedCount: val.resisted,
        passedCount: val.passed,
      });
    });

    return results.sort((a, b) => b.count - a.count);
  }

  /**
   * Gets the top reported intention/reason selected by the user.
   */
  public static getTopIntention(
    events: InterventionEvent[],
    packageName?: string
  ): IntentionBreakdownItem | null {
    const breakdown = this.getIntentionBreakdown(events, packageName);
    return breakdown.length > 0 ? breakdown[0] : null;
  }

  private static calculatePeakTimeRange(events: InterventionEvent[]): string {
    const hourCounts = new Array(24).fill(0);
    events.forEach((e) => {
      if (typeof e.timestamp === 'number' && Number.isFinite(e.timestamp)) {
        const hour = new Date(e.timestamp).getHours();
        hourCounts[hour]++;
      }
    });

    let maxSum = 0;
    let peakStartHour = 20;

    for (let h = 0; h < 24; h++) {
      const nextHour = (h + 1) % 24;
      const sum = hourCounts[h] + hourCounts[nextHour];
      if (sum > maxSum) {
        maxSum = sum;
        peakStartHour = h;
      }
    }

    const startStr = `${String(peakStartHour).padStart(2, '0')}:00`;
    const endHour = (peakStartHour + 2) % 24;
    const endStr = `${String(endHour).padStart(2, '0')}:00`;
    return `${startStr}–${endStr}`;
  }

  private static prettifyPackageName(pkg: string): string {
    if (!pkg) return 'App';
    const lastDot = pkg.lastIndexOf('.');
    let base = lastDot >= 0 ? pkg.slice(lastDot + 1) : pkg;
    base = base.replace(/[^a-zA-Z0-9]/g, ' ').trim();
    if (!base) return 'App';
    return base.charAt(0).toUpperCase() + base.slice(1).toLowerCase();
  }
}
