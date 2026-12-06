import { StatisticsRepository } from '../services/statisticsRepository';
import { AdaptiveInterventionEngine } from '../services/adaptiveInterventionEngine';
import { InterventionEvent } from '../types/interventionEvent';

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

export function runAllTests() {
  const mockEvents: InterventionEvent[] = [
    {
      id: '1',
      packageName: 'com.instagram.android',
      timestamp: Date.now() - 1000 * 60 * 10,
      interventionLevel: 'GENTLE',
      dismissed: true,
      continued: false,
      passRequested: false,
      passDurationMinutes: 5,
      passExpired: false,
      passExtendedCount: 0,
      estimatedDuration: 5,
      behaviorType: 'LIKELY_AUTOMATIC',
      result: 'CLOSED',
    },
    {
      id: '2',
      packageName: 'com.instagram.android',
      timestamp: Date.now() - 1000 * 60 * 5,
      interventionLevel: 'BALANCED',
      dismissed: false,
      continued: true,
      passRequested: true,
      passDurationMinutes: 5,
      passExpired: true,
      passExtendedCount: 1,
      estimatedDuration: 5,
      behaviorType: 'INTENTIONAL',
      result: 'PASSED',
    },
    {
      id: '3',
      packageName: 'com.instagram.android',
      timestamp: Date.now() - 1000 * 60 * 2,
      interventionLevel: 'BALANCED',
      dismissed: true,
      continued: false,
      passRequested: false,
      passDurationMinutes: 5,
      passExpired: false,
      passExtendedCount: 0,
      estimatedDuration: 5,
      behaviorType: 'LIKELY_AUTOMATIC',
      result: 'CLOSED',
    },
  ];

  // 1. StatisticsRepository tests
  const total = StatisticsRepository.getTotalAttempts(mockEvents);
  assert(total === 3, `Expected total attempts 3, got ${total}`);

  const resisted = StatisticsRepository.getResistedAttempts(mockEvents);
  assert(resisted === 2, `Expected resisted attempts 2, got ${resisted}`);

  const resistData = StatisticsRepository.getResistRate(mockEvents);
  assert(resistData.percentageString === '67%', `Expected '67%', got ${resistData.percentageString}`);

  const emptyResistData = StatisticsRepository.getResistRate([]);
  assert(emptyResistData.percentageString === '--', `Expected '--', got ${emptyResistData.percentageString}`);

  const timeAvoided = StatisticsRepository.getEstimatedTimeAvoided(mockEvents, 8);
  assert(timeAvoided.minutes === 16, `Expected 16 min avoided, got ${timeAvoided.minutes}`);

  const weeklyComp = StatisticsRepository.getWeeklyComparison(mockEvents, 8);
  assert(weeklyComp.hasEnoughData === true, `Expected weekly comparison to have enough data`);

  const temptationsAll = StatisticsRepository.getTopTemptations(mockEvents, [], 8);
  assert(temptationsAll.length === 1, `Expected 1 temptation, got ${temptationsAll.length}`);

  const temptationsFiltered = StatisticsRepository.getTopTemptations(mockEvents, [], 8, undefined, ['com.other.app']);
  assert(temptationsFiltered.length === 0, `Expected 0 temptations when filtered, got ${temptationsFiltered.length}`);

  const temptationsSelected = StatisticsRepository.getTopTemptations(mockEvents, [], 8, undefined, ['com.instagram.android']);
  assert(temptationsSelected.length === 1, `Expected 1 temptation when selected, got ${temptationsSelected.length}`);

  // 2. AdaptiveInterventionEngine tests
  const engine = new AdaptiveInterventionEngine();
  const strictLevel = engine.evaluateInterventionLevel('com.instagram.android', [], true);
  assert(strictLevel === 'STRICT', `Expected STRICT, got ${strictLevel}`);

  const gentleLevel = engine.evaluateInterventionLevel('com.instagram.android', [], false);
  assert(gentleLevel === 'GENTLE', `Expected GENTLE, got ${gentleLevel}`);

  const now = Date.now();
  const balancedEvents: InterventionEvent[] = [
    {
      id: '1',
      packageName: 'com.instagram.android',
      timestamp: now - 1000 * 60 * 15,
      interventionLevel: 'GENTLE',
      dismissed: true,
      continued: false,
      passRequested: false,
      passDurationMinutes: 5,
      passExpired: false,
      passExtendedCount: 0,
      estimatedDuration: 5,
      behaviorType: 'UNKNOWN',
      result: 'CLOSED',
    },
    {
      id: '2',
      packageName: 'com.instagram.android',
      timestamp: now - 1000 * 60 * 10,
      interventionLevel: 'GENTLE',
      dismissed: true,
      continued: false,
      passRequested: false,
      passDurationMinutes: 5,
      passExpired: false,
      passExtendedCount: 0,
      estimatedDuration: 5,
      behaviorType: 'UNKNOWN',
      result: 'CLOSED',
    },
  ];

  // 3. Intention analysis tests
  const intentionEvents: InterventionEvent[] = [
    {
      id: '10',
      packageName: 'com.instagram.android',
      timestamp: Date.now() - 1000 * 60 * 15,
      interventionLevel: 'BALANCED',
      dismissed: false,
      continued: true,
      passRequested: true,
      passDurationMinutes: 5,
      passExpired: false,
      passExtendedCount: 0,
      estimatedDuration: 5,
      behaviorType: 'INTENTIONAL',
      reason: 'Message someone',
      result: 'PASSED',
    },
    {
      id: '11',
      packageName: 'com.instagram.android',
      timestamp: Date.now() - 1000 * 60 * 10,
      interventionLevel: 'HIGH',
      dismissed: true,
      continued: false,
      passRequested: false,
      passDurationMinutes: 5,
      passExpired: false,
      passExtendedCount: 0,
      estimatedDuration: 5,
      behaviorType: 'LIKELY_AUTOMATIC',
      reason: 'Just checking',
      result: 'CLOSED',
    },
    {
      id: '12',
      packageName: 'com.instagram.android',
      timestamp: Date.now() - 1000 * 60 * 5,
      interventionLevel: 'HIGH',
      dismissed: false,
      continued: true,
      passRequested: true,
      passDurationMinutes: 5,
      passExpired: false,
      passExtendedCount: 0,
      estimatedDuration: 5,
      behaviorType: 'INTENTIONAL',
      reason: 'Message someone',
      result: 'PASSED',
    },
  ];

  const breakdown = StatisticsRepository.getIntentionBreakdown(intentionEvents);
  assert(breakdown.length === 2, `Expected 2 intention types, got ${breakdown.length}`);
  assert(breakdown[0].reason === 'Message someone', `Expected top intention 'Message someone', got ${breakdown[0].reason}`);
  assert(breakdown[0].count === 2, `Expected count 2, got ${breakdown[0].count}`);
  assert(breakdown[0].percentage === 67, `Expected 67%, got ${breakdown[0].percentage}`);

  const topIntention = StatisticsRepository.getTopIntention(intentionEvents);
  assert(topIntention?.reason === 'Message someone', `Expected top intention 'Message someone'`);

  console.log('All Void core unit tests passed successfully!');
}

runAllTests();
