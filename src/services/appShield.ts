import { Platform } from 'react-native';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useVoidStore } from '../store/useVoidStore';
import { isAppMatchingSelected, resolveCanonicalAppId } from './installedApps';
import { openExternalApp } from './appLauncher';
import { isIOSAntiScrollExpired, stopIOSAntiScrollCountdown } from './iosAntiScrollCountdown';

const DETOX_ROUTE_DEDUPE_MS = 400;
const MAX_URL_AGE_MS = 60000; // 60s validity for native intervention links

let lastDetoxRoute: { appId: string; at: number; isPassExpired?: boolean; isAntiScroll?: boolean } | null = null;

export function clearDetoxDedupe() {
  lastDetoxRoute = null;
}

export type DetoxRouteParams = {
  targetPackageName: string;
  targetAppName: string;
  isPassExpired?: string;
  isAntiScroll?: string;
  scrollCount?: string;
  initialStep?: string;
};

export function parseInterceptUrl(url: string): { appId: string; appName?: string; ts?: number; isPassExpired?: boolean; isAntiScroll?: boolean; scrollCount?: number; initialStep?: string } | null {
  const parsed = Linking.parse(url);
  const path = (parsed.path ?? (parsed as Record<string, unknown>).pathname as string | undefined ?? parsed.hostname ?? '').toLowerCase();
  const hostname = (parsed.hostname ?? '').toLowerCase();

  const isDetoxPath =
    path === 'detox' ||
    path.startsWith('detox/') ||
    hostname === 'detox';
  const isPassExpiredPath =
    path === 'pass-expired' ||
    path.startsWith('pass-expired/') ||
    hostname === 'pass-expired';
  const isAntiScrollPath =
    path === 'anti-scroll' ||
    path.startsWith('anti-scroll/') ||
    hostname === 'anti-scroll';
  const isInterceptPath =
    path === 'intercept' ||
    path.startsWith('intercept/') ||
    hostname === 'intercept' ||
    path === 'launch' ||
    hostname === 'launch' ||
    path === 'open' ||
    hostname === 'open';

  if (!isDetoxPath && !isPassExpiredPath && !isAntiScrollPath && !isInterceptPath) {
    return null;
  }

  const params = parsed.queryParams ?? {};
  let appId: string | null =
    typeof params.targetPackageName === 'string' ? params.targetPackageName :
      typeof params.appId === 'string' ? params.appId :
        typeof params.app === 'string' ? params.app :
          typeof params.packageName === 'string' ? params.packageName :
            typeof params.pkg === 'string' ? params.pkg :
              null;

  // Fallback: extract app ID from sub-path (e.g. void://detox/instagram or void://detox/com.burbn.instagram)
  if (!appId && path.includes('/')) {
    const segments = path.split('/').filter(Boolean);
    if (segments.length > 1) {
      appId = segments[1];
    }
  }

  const appName =
    typeof params.targetAppName === 'string' ? params.targetAppName :
      typeof params.appName === 'string' ? params.appName :
        typeof params.name === 'string' ? params.name :
          typeof params.label === 'string' ? params.label :
            undefined;

  const isPassExpired = isPassExpiredPath || params.isPassExpired === 'true' || params.passExpired === 'true';
  const isAntiScroll = isAntiScrollPath || params.isAntiScroll === 'true' || params.antiScroll === 'true';
  const scrollCountStr = typeof params.scrollCount === 'string' ? params.scrollCount : undefined;
  const scrollCount = scrollCountStr ? parseInt(scrollCountStr, 10) : undefined;
  const initialStep = typeof params.initialStep === 'string' ? params.initialStep : undefined;

  const tsStr = typeof params.ts === 'string' ? params.ts : undefined;
  const parsedTs = tsStr ? parseInt(tsStr, 10) : undefined;
  const ts = parsedTs && !isNaN(parsedTs) ? parsedTs : (Platform.OS === 'ios' ? Date.now() : undefined);

  if (!appId) return null;
  return { appId, appName, ts, isPassExpired, isAntiScroll, scrollCount: scrollCount && !isNaN(scrollCount) ? scrollCount : undefined, initialStep };
}

let lastProcessedTs: number = 0;

function resolveAppName(appId: string, hint?: string): string {
  if (hint && hint.trim()) return hint;
  if (!appId) return 'app';
  const lastDot = appId.lastIndexOf('.');
  let base = lastDot >= 0 ? appId.slice(lastDot + 1) : appId;
  base = base.replace(/[^a-zA-Z0-9\s-]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!base) return 'app';
  return base.charAt(0).toUpperCase() + base.slice(1).toLowerCase();
}

function prepareDetoxRoute(
  appId: string,
  appName?: string,
  at: number = Date.now(),
  fromNativeIntervention = false,
  isPassExpired = false,
  isAntiScroll = false,
  scrollCount?: number,
  initialStep?: string,
): DetoxRouteParams | null {
  if (!appId || typeof appId !== 'string' || appId.trim() === '') {
    return null;
  }

  const store = useVoidStore.getState();
  store.pruneExpiredPasses();

  // Separate anti-scroll and detox systems so each honors its own toggle
  if (isAntiScroll) {
    if (store.settings.antiScrollEnabled === false) {
      return null;
    }
  } else {
    if (store.settings.detoxEnabled === false) {
      return null;
    }
  }

  // Ensure the app is actually in protected apps (with cross-platform alias awareness)
  const selected = store.selectedAppIds;
  const matchedAppId = isAppMatchingSelected(appId, selected);
  if (!fromNativeIntervention) {
    if (store.hydrated) {
      if (!matchedAppId) {
        return null;
      }
    } else if (Array.isArray(selected) && selected.length > 0 && !matchedAppId) {
      return null;
    }
  }

  const effectiveAppId = matchedAppId || resolveCanonicalAppId(appId);

  // Only count attempt if route is genuinely valid and in opening process (detox)
  if (!isAntiScroll && !isPassExpired) {
    store.recordOpenAttempt(effectiveAppId);
  }

  lastDetoxRoute = { appId: effectiveAppId, at, isPassExpired, isAntiScroll };

  return {
    targetPackageName: effectiveAppId,
    targetAppName: resolveAppName(effectiveAppId, appName),
    ...(isPassExpired ? { isPassExpired: 'true' } : {}),
    ...(isAntiScroll ? { isAntiScroll: 'true' } : {}),
    ...(scrollCount !== undefined ? { scrollCount: String(scrollCount) } : {}),
    ...(initialStep ? { initialStep } : {}),
  };
}

export function resolveInitialDetoxRoute(url: string): DetoxRouteParams | null {
  const parsed = parseInterceptUrl(url);
  if (!parsed || !parsed.appId) return null;

  const now = Date.now();
  // Reject stale URLs only when a specific expired ts is provided
  if (parsed.ts && (now - parsed.ts > MAX_URL_AGE_MS || parsed.ts > now + 5000)) {
    return null;
  }

  // On iOS, if the app already has an active pass, don't show detox screen
  if (Platform.OS === 'ios' && !parsed.isAntiScroll && !parsed.isPassExpired) {
    const store = useVoidStore.getState();
    const matchedAppId = isAppMatchingSelected(parsed.appId, store.selectedAppIds);
    if (matchedAppId && store.hasActivePass(matchedAppId)) {
      void openExternalApp(matchedAppId);
      return null;
    }
  }

  lastProcessedTs = parsed.ts ?? now;
  const fromNative = true;
  return prepareDetoxRoute(parsed.appId, parsed.appName, now, fromNative, parsed.isPassExpired, parsed.isAntiScroll, parsed.scrollCount);
}

export async function handleIncomingUrl(url: string): Promise<void> {
  const parsed = parseInterceptUrl(url);
  if (!parsed || !parsed.appId) return;

  const { appId } = parsed;
  const now = Date.now();

  // Reject stale URLs only if an explicit expired timestamp was provided
  if (parsed.ts && (now - parsed.ts > MAX_URL_AGE_MS || parsed.ts > now + 5000)) {
    return;
  }

  const isNewNativeTimestamp = typeof parsed.ts === 'number' && parsed.ts !== lastProcessedTs;
  if (parsed.ts && parsed.ts === lastProcessedTs && (now - lastProcessedTs < 1500)) {
    return;
  }
  lastProcessedTs = parsed.ts ?? now;

  // On iOS: if the app already has an active pass, check if anti-scroll countdown expired first;
  // otherwise open the target app directly without blocking
  if (Platform.OS === 'ios' && !parsed.isAntiScroll && !parsed.isPassExpired) {
    const store = useVoidStore.getState();
    const matchedAppId = isAppMatchingSelected(appId, store.selectedAppIds);
    if (matchedAppId && store.hasActivePass(matchedAppId)) {
      if (store.settings.antiScrollEnabled !== false && (await isIOSAntiScrollExpired(matchedAppId))) {
        await stopIOSAntiScrollCountdown(matchedAppId);
        const expiredRoute = prepareDetoxRoute(
          matchedAppId,
          parsed.appName,
          now,
          true,
          false,
          true,
        );
        if (expiredRoute) {
          router.replace({
            pathname: '/anti-scroll',
            params: expiredRoute,
          });
          return;
        }
      }
      await openExternalApp(matchedAppId);
      return;
    }
  }

  // Deduplicate rapid repeat calls without a fresh native timestamp, but never block new native launches
  if (
    !isNewNativeTimestamp &&
    lastDetoxRoute &&
    lastDetoxRoute.appId === appId &&
    !!lastDetoxRoute.isPassExpired === !!parsed.isPassExpired &&
    !!lastDetoxRoute.isAntiScroll === !!parsed.isAntiScroll &&
    now - lastDetoxRoute.at < DETOX_ROUTE_DEDUPE_MS
  ) {
    return;
  }

  const fromNative = true;
  const routeParams = prepareDetoxRoute(appId, parsed.appName, now, fromNative, parsed.isPassExpired, parsed.isAntiScroll, parsed.scrollCount, parsed.initialStep);
  if (!routeParams) return;

  if (parsed.isAntiScroll) {
    router.replace({
      pathname: '/anti-scroll',
      params: routeParams,
    });
  } else if (parsed.isPassExpired) {
    router.replace({
      pathname: '/pass-expired',
      params: routeParams,
    });
  } else {
    router.replace({
      pathname: '/detox',
      params: routeParams,
    });
  }
}
