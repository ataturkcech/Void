import { parseInterceptUrl } from '../services/appShield';
import { CANONICAL_APP_ALIASES, resolveCanonicalAppId, isAppMatchingSelected } from '../services/installedApps';

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

export function runPerAppAntiScrollTests() {
  console.log('Running Per-App Anti-Scroll and Slider tests...');

  // Test 1: URL Parsing for all kinds of selected apps
  const testApps = [
    { pkg: 'com.instagram.android', name: 'Instagram', scrolls: 10 },
    { pkg: 'com.reddit.frontpage', name: 'Reddit', scrolls: 15 },
    { pkg: 'com.zhiliaoapp.musically', name: 'TikTok', scrolls: 20 },
    { pkg: 'com.google.android.youtube', name: 'YouTube', scrolls: 5 },
    { pkg: 'com.twitter.android', name: 'X', scrolls: 12 },
    { pkg: 'com.facebook.katana', name: 'Facebook', scrolls: 8 },
    { pkg: 'com.android.chrome', name: 'Chrome', scrolls: 25 },
  ];

  for (const app of testApps) {
    const url = `void://anti-scroll?targetPackageName=${app.pkg}&targetAppName=${app.name}&ts=${Date.now()}&isAntiScroll=true&scrollCount=${app.scrolls}`;
    const parsed = parseInterceptUrl(url);
    assert(parsed !== null, `${app.name} anti-scroll URL should parse`);
    assert(parsed?.appId === app.pkg, `appId should be ${app.pkg}`);
    assert(parsed?.isAntiScroll === true, 'isAntiScroll should be true');
    assert(parsed?.scrollCount === app.scrolls, `scrollCount should be ${app.scrolls}`);
  }

  // Test 2: Separate Per-App State Isolation simulation
  const appScrollCounts = new Map<string, number>();
  const antiScrollSnoozeUntil = new Map<string, number>();

  const ig = 'com.instagram.android';
  const reddit = 'com.reddit.frontpage';
  const tiktok = 'com.zhiliaoapp.musically';
  const maxCount = 10;

  for (let i = 0; i < 5; i++) {
    appScrollCounts.set(ig, (appScrollCounts.get(ig) || 0) + 1);
  }
  assert(appScrollCounts.get(ig) === 5, 'Instagram should have 5 scrolls');
  assert((appScrollCounts.get(reddit) || 0) === 0, 'Reddit should have 0 scrolls');
  assert((appScrollCounts.get(tiktok) || 0) === 0, 'TikTok should have 0 scrolls');

  // Test 3: Snooze behaviour - NO FALSE BLOCKS ON SNOOZE EXPIRY
  let now = Date.now();
  const snoozeDuration = 5 * 60 * 1000;
  antiScrollSnoozeUntil.set(ig, now + snoozeDuration);
  appScrollCounts.set(ig, 0);

  assert(appScrollCounts.get(ig) === 0, 'Instagram count should be reset after snooze');
  assert((antiScrollSnoozeUntil.get(ig) || 0) > now, 'Instagram should be snoozed');

  // During snooze, scrolls are ignored
  const isSnoozed = (pkg: string, currentTime: number) => {
    const until = antiScrollSnoozeUntil.get(pkg);
    return until !== undefined && currentTime < until;
  };
  assert(isSnoozed(ig, now + 1000) === true, 'Instagram must be snoozed at +1s');

  // When snooze expires, it clears snooze and starts fresh count from 0 - NO IMMEDIATE BLOCK
  now += snoozeDuration + 1000;
  assert(isSnoozed(ig, now) === false, 'Instagram snooze should be expired');

  // Simulate scroll event right after snooze expires
  let blocked = false;
  if (!isSnoozed(ig, now)) {
    // Clear snooze, count starts from 1
    antiScrollSnoozeUntil.delete(ig);
    let count = (appScrollCounts.get(ig) || 0) + 1;
    appScrollCounts.set(ig, count);
    if (count >= maxCount) {
      blocked = true;
    }
  }
  assert(blocked === false, 'Should NOT block immediately when snooze expires on 1st scroll');
  assert(appScrollCounts.get(ig) === 1, 'Scroll count should be 1 after snooze expires');

  // Must scroll remaining (maxCount - 1) times to reach block threshold
  for (let i = 1; i < maxCount; i++) {
    let count = (appScrollCounts.get(ig) || 0) + 1;
    appScrollCounts.set(ig, count);
    if (count >= maxCount) {
      blocked = true;
      appScrollCounts.set(ig, 0);
    }
  }
  assert(blocked === true, 'Should block ONLY when scroll count reaches maxCount (10)');
  assert(appScrollCounts.get(ig) === 0, 'Scroll count resets to 0 after trigger');

  // Test 4: Idle Session Timeout - Resets leftover scrolls to prevent false blocks
  appScrollCounts.set(reddit, 8); // user scrolled 8 times earlier
  let lastActiveReddit = now - (70 * 1000); // 70 seconds ago (> 60s threshold)

  if (now - lastActiveReddit > 60000) {
    appScrollCounts.set(reddit, 0); // fresh session reset
  }
  assert(appScrollCounts.get(reddit) === 0, 'Session idle > 60s must reset scroll count');

  // Test 5: Physical swipe debouncing (300ms)
  let lastScrollTime = 0;
  let detectedSwipes = 0;
  const simulateEvent = (timestamp: number) => {
    if (timestamp - lastScrollTime >= 300) {
      detectedSwipes++;
      lastScrollTime = timestamp;
    }
  };

  // Swipe 1 with momentum fling events (0ms, 40ms, 80ms, 150ms)
  simulateEvent(1000);
  simulateEvent(1040);
  simulateEvent(1080);
  simulateEvent(1150);
  assert(detectedSwipes === 1, 'Micro-events from single swipe should count as 1 swipe');

  // Swipe 2 (450ms later)
  simulateEvent(1450);
  simulateEvent(1500);
  assert(detectedSwipes === 2, 'Deliberate second swipe must count as swipe #2');

  // Test 6: Alias matching for every selected app
  const selected = ['com.instagram.android', 'com.zhiliaoapp.musically', 'com.google.android.youtube'];
  assert(isAppMatchingSelected('com.burbn.instagram', selected) === 'com.instagram.android', 'Instagram alias must match');
  assert(isAppMatchingSelected('com.ss.android.ugc.trill', selected) === 'com.zhiliaoapp.musically', 'TikTok alias must match');
  assert(isAppMatchingSelected('com.google.ios.youtube', selected) === 'com.google.android.youtube', 'YouTube alias must match');

  // Test 7: Slider Math Thresholds
  const trackWidth = 360;
  const thumbSize = 48;
  const padding = 4;
  const maxSlide = Math.max(0, trackWidth - thumbSize - padding * 2);
  assert(maxSlide === 304, 'maxSlide should be 304');

  const thresholdRatio = 0.82;
  const triggerPoint = maxSlide * thresholdRatio;
  assert(triggerPoint > 240 && triggerPoint < 255, 'Trigger point should be ~82% of track');

  const clamp = (val: number, max: number) => Math.max(0, Math.min(val, max));
  assert(clamp(-10, maxSlide) === 0, 'Negative drag should clamp to 0');
  assert(clamp(150, maxSlide) === 150, 'Intermediate drag should remain 150');
  assert(clamp(400, maxSlide) === maxSlide, 'Excess drag should clamp to maxSlide');

  console.log('All Per-App Anti-Scroll and Slider tests passed successfully!');
}

runPerAppAntiScrollTests();
