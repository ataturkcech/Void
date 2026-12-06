export type InterventionLevel = 'GENTLE' | 'BALANCED' | 'HIGH' | 'STRICT';

export type BehaviorType =
  | 'INTENTIONAL'
  | 'LIKELY_AUTOMATIC'
  | 'REPEATED_CHECK'
  | 'PASS_USAGE'
  | 'UNKNOWN';

export type InterventionResult = 'CLOSED' | 'PASSED' | 'EXTENDED' | 'EXPIRED' | 'CANCELLED';

export interface InterventionEvent {
  id: string;
  packageName: string;
  timestamp: number;
  interventionLevel: InterventionLevel;
  dismissed: boolean;
  continued: boolean;
  passRequested: boolean;
  passDurationMinutes: number;
  passExpired: boolean;
  passExtendedCount: number;
  sessionStartTime?: number;
  sessionEndTime?: number;
  estimatedDuration: number;
  behaviorType: BehaviorType;
  reason?: string;
  result: InterventionResult;
}

export const BEHAVIOR_TYPE_LABELS: Record<BehaviorType, { label: string; description: string }> = {
  INTENTIONAL: {
    label: 'Intentional session',
    description: 'Requested planned access with a clear purpose',
  },
  LIKELY_AUTOMATIC: {
    label: 'Likely automatic',
    description: 'Opened reflexively or repeatedly in a short timeframe',
  },
  REPEATED_CHECK: {
    label: 'Repeated check',
    description: 'Reopened shortly after a previous session or close',
  },
  PASS_USAGE: {
    label: 'Intentional session',
    description: 'Started a timed focus pass',
  },
  UNKNOWN: {
    label: 'Standard opening',
    description: 'General application open event',
  },
};
