import { getIOSSchemeForApp, IOS_APP_SCHEMES } from '../services/appLauncher';
import {
  resolveCanonicalAppId,
  isAppMatchingSelected,
  CANONICAL_APP_ALIASES,
} from '../services/installedApps';
import { parseInterceptUrl } from '../services/appShield';
import { getIOSDetoxSetupInstructions } from '../services/iosScreenTime';
import { computeIOSAntiScrollSeconds } from '../services/iosAntiScrollCountdown';

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

export function runIOSDetoxTests() {
  console.log('Running iOS Detox Compatibility tests...');

  // 1. Test scheme mapping for all major apps
  assert(getIOSSchemeForApp('com.instagram.android') === 'instagram://', 'Instagram scheme failed');
  assert(getIOSSchemeForApp('com.burbn.instagram') === 'instagram://', 'Instagram iOS bundle failed');
  assert(getIOSSchemeForApp('instagram') === 'instagram://', 'Instagram name failed');

  assert(getIOSSchemeForApp('com.zhiliaoapp.musically') === 'snssdk1233://', 'TikTok package failed');
  assert(getIOSSchemeForApp('tiktok') === 'snssdk1233://', 'TikTok name failed');

  assert(getIOSSchemeForApp('com.google.android.youtube') === 'youtube://', 'YouTube package failed');
  assert(getIOSSchemeForApp('youtube') === 'youtube://', 'YouTube name failed');

  assert(getIOSSchemeForApp('com.twitter.android') === 'twitter://', 'Twitter package failed');
  assert(getIOSSchemeForApp('x') === 'twitter://', 'X name failed');

  assert(getIOSSchemeForApp('org.telegram.messenger') === 'tg://', 'Telegram package failed');
  assert(getIOSSchemeForApp('com.spotify.music') === 'spotify://', 'Spotify package failed');
  assert(getIOSSchemeForApp('com.linkedin.android') === 'linkedin://', 'LinkedIn package failed');
  assert(getIOSSchemeForApp('tv.twitch.android.app') === 'twitch://', 'Twitch package failed');
  assert(getIOSSchemeForApp('shortcuts') === 'shortcuts://', 'Shortcuts scheme failed');

  // Fallback scheme generation
  const customScheme = getIOSSchemeForApp('com.custom.appname');
  assert(customScheme === 'appname://', `Expected custom appname://, got "${customScheme}"`);

  // 2. Test canonical alias resolution
  assert(
    resolveCanonicalAppId('com.burbn.instagram') === 'com.instagram.android',
    'Instagram alias resolution failed'
  );
  assert(
    resolveCanonicalAppId('instagram') === 'com.instagram.android',
    'Instagram simple alias failed'
  );
  assert(
    resolveCanonicalAppId('tiktok') === 'com.zhiliaoapp.musically',
    'TikTok simple alias failed'
  );
  assert(
    resolveCanonicalAppId('twitter') === 'com.twitter.android',
    'Twitter simple alias failed'
  );

  // 3. Test selected app matching
  const selectedApps = ['com.instagram.android', 'com.zhiliaoapp.musically', 'com.twitter.android'];

  assert(
    isAppMatchingSelected('com.instagram.android', selectedApps) === 'com.instagram.android',
    'Direct match failed'
  );
  assert(
    isAppMatchingSelected('com.burbn.instagram', selectedApps) === 'com.instagram.android',
    'iOS bundle alias match failed'
  );
  assert(
    isAppMatchingSelected('instagram', selectedApps) === 'com.instagram.android',
    'Simple alias match failed'
  );
  assert(
    isAppMatchingSelected('tiktok', selectedApps) === 'com.zhiliaoapp.musically',
    'TikTok alias match failed'
  );
  assert(
    isAppMatchingSelected('com.unselected.app', selectedApps) === null,
    'Unselected app should return null'
  );

  // 4. Test intercept URL parsing
  const url1 = parseInterceptUrl('void://detox?targetPackageName=com.instagram.android');
  assert(url1 !== null, 'Basic detox URL failed to parse');
  assert(url1?.appId === 'com.instagram.android', 'AppId extraction failed');
  assert(typeof url1?.ts === 'number', 'Timestamp should be populated on iOS even when omitted');

  const url2 = parseInterceptUrl('void://detox?appId=instagram');
  assert(url2 !== null, 'AppId detox URL failed to parse');
  assert(url2?.appId === 'instagram', 'AppId extraction from query param failed');

  const url3 = parseInterceptUrl('void://detox/instagram');
  assert(url3 !== null, 'Path-based detox URL failed to parse');
  assert(url3?.appId === 'instagram', 'AppId extraction from path failed');

  const url4 = parseInterceptUrl('void://anti-scroll?targetPackageName=com.twitter.android&scrollCount=15');
  assert(url4 !== null, 'Anti-scroll URL failed to parse');
  assert(url4?.isAntiScroll === true, 'Anti-scroll flag not set');
  assert(url4?.scrollCount === 15, 'Scroll count not parsed');

  const url5 = parseInterceptUrl('void://pass-expired?targetPackageName=com.instagram.android');
  assert(url5 !== null, 'Pass expired URL failed to parse');
  assert(url5?.isPassExpired === true, 'Pass expired flag not set');

  // 5. Test iOS Detox setup instructions
  const instructions = getIOSDetoxSetupInstructions('Instagram');
  assert(instructions.includes('Apple Shortcuts'), 'Instructions missing Shortcuts');
  assert(instructions.includes('Instagram'), 'Instructions missing app name');
  assert(instructions.includes('void://detox'), 'Instructions missing URL scheme');

  // 6. Test iOS Anti-Scroll countdown duration calculation
  assert(computeIOSAntiScrollSeconds(5, true) === 60, 'Message someone should use 60s countdown');
  assert(computeIOSAntiScrollSeconds(3, false) === 180, '3 min pass should use 180s countdown');
  assert(computeIOSAntiScrollSeconds(0.5, false) === 60, 'Countdown should clamp to minimum 60s');

  console.log('All iOS Detox Compatibility tests passed successfully!');
}

runIOSDetoxTests();

