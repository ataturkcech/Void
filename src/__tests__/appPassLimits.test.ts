import { useVoidStore } from '../store/useVoidStore';
import { getPassesUsedToday, getTodayString } from '../types/void';

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

export function runPerAppPassLimitTests() {
  console.log('Running Per-App Pass Limit tests...');

  const store = useVoidStore.getState();

  // 1. Initial default state
  const defaultLimit = store.settings.dailyPassLimit;
  assert(defaultLimit === 3, `Expected default pass limit 3, got ${defaultLimit}`);

  const initialAppLimit = store.getAppPassLimit('com.instagram.android');
  assert(
    initialAppLimit === defaultLimit,
    `Unset app should fall back to default pass limit ${defaultLimit}, got ${initialAppLimit}`
  );

  // 2. Set individual app pass limit
  store.setAppPassLimit('com.instagram.android', 6);
  assert(
    useVoidStore.getState().getAppPassLimit('com.instagram.android') === 6,
    'com.instagram.android pass limit should be 6'
  );

  // 3. Other apps should still return default
  assert(
    useVoidStore.getState().getAppPassLimit('com.google.android.youtube') === defaultLimit,
    'Unset app should still have default pass limit'
  );

  // 4. Set individual limit to 0 (strict mode for that specific app)
  store.setAppPassLimit('com.zhiliaoapp.musically', 0);
  assert(
    useVoidStore.getState().getAppPassLimit('com.zhiliaoapp.musically') === 0,
    'App set to 0 should return 0 pass limit'
  );

  // 5. Check remaining passes calculation
  const today = getTodayString();
  useVoidStore.setState({
    dailyPassHistory: [
      {
        date: today,
        passesUsed: 3,
        passesUsedByApp: {
          'com.instagram.android': 2,
          'com.zhiliaoapp.musically': 0,
          'com.google.android.youtube': 1,
        },
      },
    ],
  });

  // Instagram: limit 6, used 2 -> 4 remaining
  const instaRemaining = useVoidStore.getState().getDailyPassesRemaining('com.instagram.android');
  assert(instaRemaining === 4, `Expected 4 passes remaining for Instagram, got ${instaRemaining}`);

  // TikTok: limit 0, used 0 -> 0 remaining
  const tiktokRemaining = useVoidStore.getState().getDailyPassesRemaining('com.zhiliaoapp.musically');
  assert(tiktokRemaining === 0, `Expected 0 passes remaining for TikTok, got ${tiktokRemaining}`);

  // YouTube: default limit 3, used 1 -> 2 remaining
  const youtubeRemaining = useVoidStore.getState().getDailyPassesRemaining('com.google.android.youtube');
  assert(youtubeRemaining === 2, `Expected 2 passes remaining for YouTube, got ${youtubeRemaining}`);

  // 6. Test grantPass boundary with per-app limit
  // TikTok has 0 allowed -> grantPass should fail
  const grantTiktok = useVoidStore.getState().grantPass('com.zhiliaoapp.musically');
  assert(grantTiktok === false, 'grantPass should return false when app limit is 0');

  // Instagram has 4 remaining -> grantPass should succeed
  const grantInsta = useVoidStore.getState().grantPass('com.instagram.android');
  assert(grantInsta === true, 'grantPass should return true when app has passes remaining');

  // Exhaust YouTube passes (limit 3, used 3)
  useVoidStore.setState({
    dailyPassHistory: [
      {
        date: today,
        passesUsed: 5,
        passesUsedByApp: {
          'com.instagram.android': 2,
          'com.zhiliaoapp.musically': 0,
          'com.google.android.youtube': 3,
        },
      },
    ],
  });
  const grantYoutubeExhausted = useVoidStore.getState().grantPass('com.google.android.youtube');
  assert(grantYoutubeExhausted === false, 'grantPass should return false when YouTube reached 3 passes');

  // 7. Test removeAppPassLimit resets to default
  store.removeAppPassLimit('com.instagram.android');
  assert(
    useVoidStore.getState().getAppPassLimit('com.instagram.android') === defaultLimit,
    'After removeAppPassLimit, app should return default limit'
  );

  console.log('All Per-App Pass Limit tests passed successfully!');
}
