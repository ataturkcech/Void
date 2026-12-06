import {
  DEFAULT_ACHIEVEMENTS,
  normalizeAchievements,
  evaluateAchievements,
  type Achievement,
} from '../types/void';

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

export function runAchievementTests() {
  console.log('Running Prevention-Focused Achievement tests...');

  // 1. Verify default achievements exist and are prevent-like
  assert(DEFAULT_ACHIEVEMENTS.length === 10, `Expected 10 achievements, got ${DEFAULT_ACHIEVEMENTS.length}`);
  const ids = DEFAULT_ACHIEVEMENTS.map((a) => a.id);
  assert(ids.includes('first_prevent'), 'Missing first_prevent');
  assert(ids.includes('prevent_10'), 'Missing prevent_10');
  assert(ids.includes('prevent_50'), 'Missing prevent_50');
  assert(ids.includes('prevent_100'), 'Missing prevent_100');
  assert(ids.includes('prevent_500'), 'Missing prevent_500');
  assert(ids.includes('prevent_streak_3'), 'Missing prevent_streak_3');
  assert(ids.includes('prevent_streak_7'), 'Missing prevent_streak_7');
  assert(ids.includes('mindful_breather'), 'Missing mindful_breather');
  assert(ids.includes('no_passes_day'), 'Missing no_passes_day');
  assert(ids.includes('high_resist_rate'), 'Missing high_resist_rate');

  // 2. Test legacy migration mapping
  const legacyAchievements: Achievement[] = [
    { id: 'first_day', title: 'First Step', description: '', icon: 'sunrise', unlockedAt: 123456 },
    { id: 'streak_3', title: 'On Fire', description: '', icon: 'zap', unlockedAt: 234567 },
  ];
  const migrated = normalizeAchievements(legacyAchievements);
  const firstPrevent = migrated.find((a) => a.id === 'first_prevent');
  assert(firstPrevent?.unlockedAt === 123456, 'Legacy first_day not mapped to first_prevent');
  const streak3 = migrated.find((a) => a.id === 'prevent_streak_3');
  assert(streak3?.unlockedAt === 234567, 'Legacy streak_3 not mapped to prevent_streak_3');

  // 3. Test evaluateAchievements unlock logic
  const now = 1700000000000;
  const initialAchievements = DEFAULT_ACHIEVEMENTS.map((a) => ({ ...a, unlockedAt: null }));

  const evaluated = evaluateAchievements(
    initialAchievements,
    {
      totalPrevented: 12,
      totalBreathing: 11,
      totalMindfulChoices: 14,
      totalAttempts: 14,
      resistRate: 12 / 14,
      bestStreak: 3,
    },
    now
  );

  const unlockedIds = evaluated.filter((a) => a.unlockedAt !== null).map((a) => a.id);
  assert(unlockedIds.includes('first_prevent'), 'first_prevent should unlock with 12 preventions');
  assert(unlockedIds.includes('prevent_10'), 'prevent_10 should unlock with 12 preventions');
  assert(unlockedIds.includes('prevent_streak_3'), 'prevent_streak_3 should unlock with 3-day streak');
  assert(unlockedIds.includes('mindful_breather'), 'mindful_breather should unlock with 11 breathing');

  // 4. Test that resetting streak to 0 DOES NOT relock unlocked achievements
  const afterReset = evaluateAchievements(
    evaluated,
    {
      totalPrevented: 12,
      totalBreathing: 11,
      totalMindfulChoices: 14,
      totalAttempts: 14,
      resistRate: 12 / 14,
      bestStreak: 0, // streak wiped
    },
    now + 10000
  );

  const afterResetIds = afterReset.filter((a) => a.unlockedAt !== null).map((a) => a.id);
  assert(afterResetIds.includes('prevent_streak_3'), 'prevent_streak_3 must STAY UNLOCKED when streak resets to 0');
  const streak3Obj = afterReset.find((a) => a.id === 'prevent_streak_3');
  assert(streak3Obj?.unlockedAt === now, 'Unlocked timestamp must be preserved');

  // 5. Test no_passes_day criteria
  const withNoPassDay = evaluateAchievements(
    evaluated,
    {
      totalPrevented: 15,
      totalAttempts: 15,
      bestStreak: 3,
      dailyPassHistory: [
        { date: '2026-10-21', passesUsed: 0, preventedCount: 5 },
      ],
    },
    now + 20000
  );
  const noPassObj = withNoPassDay.find((a) => a.id === 'no_passes_day');
  assert(noPassObj?.unlockedAt !== null, 'no_passes_day should unlock when past day had 0 passes and >= 1 prevented');

  // 6. Test high_resist_rate criteria
  const withHighResist = evaluateAchievements(
    evaluated,
    {
      totalPrevented: 18,
      totalAttempts: 20,
      resistRate: 0.9,
      bestStreak: 3,
    },
    now + 30000
  );
  const highResistObj = withHighResist.find((a) => a.id === 'high_resist_rate');
  assert(highResistObj?.unlockedAt !== null, 'high_resist_rate should unlock with 20 attempts and 90% resist rate');

  console.log('All Achievement tests passed successfully!');
}

runAchievementTests();
