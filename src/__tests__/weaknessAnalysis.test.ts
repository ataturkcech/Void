import {
  analyzeAppWeakness,
  applyRecommendedAction,
} from '../services/weaknessAnalysisEngine';
import { InterventionEvent } from '../types/interventionEvent';

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

function makeEvent(
  id: string,
  hour: number,
  overrides: Partial<InterventionEvent> = {},
): InterventionEvent {
  const d = new Date(2026, 11, 6, hour, 10, 0, 0);
  return {
    id,
    packageName: 'com.instagram.android',
    timestamp: d.getTime(),
    interventionLevel: 'BALANCED',
    dismissed: false,
    continued: true,
    passRequested: true,
    passDurationMinutes: 5,
    passExpired: false,
    passExtendedCount: 0,
    estimatedDuration: 5,
    behaviorType: 'INTENTIONAL',
    reason: 'Boredom',
    result: 'PASSED',
    ...overrides,
  };
}

export function runWeaknessAnalysisTests() {
  const baseSchedule = {
    enabled: false,
    startHour: 9,
    startMinute: 0,
    endHour: 17,
    endMinute: 0,
    days: [1, 2, 3, 4, 5],
  };

  const baseSleep = {
    enabled: false,
    startHour: 23,
    startMinute: 0,
    endHour: 7,
    endMinute: 0,
  };

  // 1. Peak at 13:00 with 3s pause -> advises 8s pause & 12:30–14:00 shield
  const peakEvents = [
    makeEvent('p1', 13),
    makeEvent('p2', 13),
    makeEvent('p3', 13),
    makeEvent('p4', 19, { dismissed: true, continued: false, passRequested: false, result: 'CLOSED' }),
  ];

  const peakResult = analyzeAppWeakness({
    packageName: 'com.instagram.android',
    appName: 'Instagram',
    events: peakEvents,
    currentPauseSeconds: 3,
    currentDurationMinutes: 5,
    currentPassLimit: 5,
    currentAntiScrollCount: 5,
    currentFocusSchedule: baseSchedule,
    currentSleepConfig: baseSleep,
  });

  assert(peakResult.pattern === 'PEAK_WINDOW_URGE', `Expected PEAK_WINDOW_URGE, got ${peakResult.pattern}`);
  assert(peakResult.peakWindowLabel === '12:30–14:00', `Expected 12:30–14:00, got ${peakResult.peakWindowLabel}`);
  assert(peakResult.action?.type === 'BOOST_PAUSE_AND_SHIELD', 'Expected BOOST_PAUSE_AND_SHIELD action');
  if (peakResult.action?.type === 'BOOST_PAUSE_AND_SHIELD') {
    assert(peakResult.action.targetPauseSeconds === 8, `Expected 8s pause, got ${peakResult.action.targetPauseSeconds}`);
    assert(peakResult.action.scheduleStartHour === 12 && peakResult.action.scheduleStartMinute === 30, 'Expected 12:30 start');
    assert(peakResult.action.scheduleEndHour === 14 && peakResult.action.scheduleEndMinute === 0, 'Expected 14:00 end');
  }

  // 2. Late-night peak at 23:00 -> advises Sleep Shield
  const nightEvents = [
    makeEvent('n1', 23),
    makeEvent('n2', 23),
    makeEvent('n3', 0),
  ];

  const nightResult = analyzeAppWeakness({
    packageName: 'com.instagram.android',
    appName: 'Instagram',
    events: nightEvents,
    currentPauseSeconds: 3,
    currentDurationMinutes: 5,
    currentPassLimit: 5,
    currentAntiScrollCount: 5,
    currentFocusSchedule: baseSchedule,
    currentSleepConfig: baseSleep,
  });

  assert(nightResult.pattern === 'LATE_NIGHT_DRIFT', `Expected LATE_NIGHT_DRIFT, got ${nightResult.pattern}`);
  assert(nightResult.action?.type === 'ENABLE_SLEEP_SHIELD', 'Expected ENABLE_SLEEP_SHIELD action');

  // 3. Session creep (extended passes) -> advises shorter duration & lower anti-scroll
  const creepEvents = [
    makeEvent('c1', 15, { passExtendedCount: 1, result: 'EXTENDED' }),
    makeEvent('c2', 16, { passExtendedCount: 1, result: 'EXTENDED' }),
    makeEvent('c3', 17),
  ];

  const creepResult = analyzeAppWeakness({
    packageName: 'com.instagram.android',
    appName: 'Instagram',
    events: creepEvents,
    currentPauseSeconds: 8,
    currentDurationMinutes: 10,
    currentPassLimit: 5,
    currentAntiScrollCount: 8,
    currentFocusSchedule: baseSchedule,
    currentSleepConfig: baseSleep,
  });

  assert(creepResult.pattern === 'SESSION_CREEP', `Expected SESSION_CREEP, got ${creepResult.pattern}`);
  assert(creepResult.action?.type === 'TIGHTEN_SESSION_AND_ANTISCROLL', 'Expected TIGHTEN_SESSION_AND_ANTISCROLL');

  // 4. Executor applies action properly
  const applied = { pause: 3, scheduleEnabled: false };
  if (peakResult.action) {
    applyRecommendedAction('com.instagram.android', peakResult.action, {
      updateSettings: (p) => {
        if (typeof p.breathingSeconds === 'number') applied.pause = p.breathingSeconds;
      },
      updateAppFocusSchedule: (_id, p) => {
        if (typeof p.enabled === 'boolean') applied.scheduleEnabled = p.enabled;
      },
      updateAppSleepConfig: () => {},
      setAppDuration: () => {},
      setAppAntiScroll: () => {},
      setAppPassLimit: () => {},
    });
  }
  assert(applied.pause === 8, 'Executor should update breathingSeconds to 8');
  assert(applied.scheduleEnabled === true, 'Executor should enable focus schedule');

  console.log('All weaknessAnalysisEngine tests passed!');
}

runWeaknessAnalysisTests();
