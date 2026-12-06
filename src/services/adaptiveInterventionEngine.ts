import { InterventionEvent, InterventionLevel, BehaviorType } from '../types/interventionEvent';

export interface InterventionThresholds {
  balancedOpensWindowMs: number; // e.g. 20 minutes
  balancedOpensMinCount: number; // e.g. 3
  highOpensWindowMs: number; // e.g. 30 minutes
  highOpensMinCount: number; // e.g. 5
  highPassesWindowMs: number; // e.g. 30 minutes
  highPassesMinCount: number; // e.g. 3
  immediateReopenWindowMs: number; // e.g. 2 minutes (120,000 ms)
}

export const DEFAULT_THRESHOLDS: InterventionThresholds = {
  balancedOpensWindowMs: 20 * 60 * 1000,
  balancedOpensMinCount: 3,
  highOpensWindowMs: 30 * 60 * 1000,
  highOpensMinCount: 5,
  highPassesWindowMs: 30 * 60 * 1000,
  highPassesMinCount: 3,
  immediateReopenWindowMs: 2 * 60 * 1000,
};

export class AdaptiveInterventionEngine {
  private thresholds: InterventionThresholds;

  constructor(thresholds: InterventionThresholds = DEFAULT_THRESHOLDS) {
    this.thresholds = thresholds;
  }

  /**
   * Evaluates recent intervention events and active settings to determine intervention level.
   */
  public evaluateInterventionLevel(
    packageName: string,
    recentEvents: InterventionEvent[],
    isStrict: boolean,
    now: number = Date.now(),
    opensOverride?: { opensIn30m?: number; opensIn20m?: number }
  ): InterventionLevel {
    if (isStrict) {
      return 'STRICT';
    }

    const pkgEvents = recentEvents.filter(
      (e) => e.packageName === packageName && e.timestamp <= now
    );
    const openingEvents = pkgEvents.filter(
      (e) => e.result === 'CLOSED' || e.result === 'PASSED' || e.result === 'CANCELLED'
    );

    // 1. High Intervention checks
    const window30m = now - this.thresholds.highOpensWindowMs;
    const eventsOpens30m = openingEvents.filter((e) => e.timestamp >= window30m).length;
    const opensIn30m = typeof opensOverride?.opensIn30m === 'number'
      ? Math.max(opensOverride.opensIn30m, eventsOpens30m)
      : eventsOpens30m;
    const passesIn30m = pkgEvents.filter((e) => e.timestamp >= window30m && e.passRequested).length;
    
    // Immediate reopening after close
    const lastEvent = pkgEvents[pkgEvents.length - 1];
    const isImmediateReopen =
      !!lastEvent &&
      lastEvent.result === 'CLOSED' &&
      now - lastEvent.timestamp < this.thresholds.immediateReopenWindowMs;

    const hasRepeatedExtensions = pkgEvents.some((e) => e.passExtendedCount >= 2);

    if (
      opensIn30m >= this.thresholds.highOpensMinCount ||
      passesIn30m >= this.thresholds.highPassesMinCount ||
      isImmediateReopen ||
      hasRepeatedExtensions
    ) {
      return 'HIGH';
    }

    // 2. Balanced Intervention check
    const window20m = now - this.thresholds.balancedOpensWindowMs;
    const eventsOpens20m = openingEvents.filter((e) => e.timestamp >= window20m).length;
    const opensIn20m = typeof opensOverride?.opensIn20m === 'number'
      ? Math.max(opensOverride.opensIn20m, eventsOpens20m)
      : eventsOpens20m;

    if (
      (typeof opensOverride?.opensIn20m === 'number' && opensIn20m >= this.thresholds.balancedOpensMinCount) ||
      (typeof opensOverride?.opensIn20m !== 'number' && eventsOpens20m >= this.thresholds.balancedOpensMinCount - 1)
    ) {
      return 'BALANCED';
    }

    // 3. Gentle Intervention (Default)
    return 'GENTLE';
  }

  /**
   * Classifies user behavior based on recent opening patterns.
   */
  public classifyBehavior(
    packageName: string,
    recentEvents: InterventionEvent[],
    passRequested: boolean,
    now: number = Date.now()
  ): BehaviorType {
    if (passRequested) {
      return 'INTENTIONAL';
    }

    const pkgEvents = recentEvents.filter(
      (e) => e.packageName === packageName && e.timestamp <= now
    );

    const window20m = now - this.thresholds.balancedOpensWindowMs;
    const opensIn20m = pkgEvents.filter((e) => e.timestamp >= window20m).length;

    const lastEvent = pkgEvents[pkgEvents.length - 1];
    const isImmediateReopen =
      !!lastEvent && (now - lastEvent.timestamp < this.thresholds.immediateReopenWindowMs);

    if (opensIn20m >= 2 || isImmediateReopen) {
      return 'LIKELY_AUTOMATIC';
    }

    const window30m = now - this.thresholds.highOpensWindowMs;
    const opensIn30m = pkgEvents.filter((e) => e.timestamp >= window30m).length;
    if (opensIn30m >= 3) {
      return 'REPEATED_CHECK';
    }

    return 'UNKNOWN';
  }
}

export const defaultEngine = new AdaptiveInterventionEngine();
