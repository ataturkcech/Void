import { router } from 'expo-router';
import { Platform } from 'react-native';
import { useVoidStore } from '../store/useVoidStore';
import {
  handleBypassAction,
  handleBypassActionWithAntiScrollSnooze,
  handleExitToHome,
  clearPassExpiredFlag,
  enableAntiScroll,
} from './nativeVoid';
import { openExternalApp } from './appLauncher';
import { clearDetoxDedupe } from './appShield';
import { isAppMatchingSelected } from './installedApps';
import { getOpeningReasonRule } from '../types/void';
import { startIOSAntiScrollCountdown, stopIOSAntiScrollCountdown } from './iosAntiScrollCountdown';

function prettifyAppName(appId: string): string {
  if (!appId) return 'app';
  const lastDot = appId.lastIndexOf('.');
  let base = lastDot >= 0 ? appId.slice(lastDot + 1) : appId;
  base = base.replace(/[^a-zA-Z0-9\s-]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!base) return 'app';
  return base.charAt(0).toUpperCase() + base.slice(1).toLowerCase();
}

export async function requestAppLaunch(appId: string): Promise<void> {
  const store = useVoidStore.getState();
  store.pruneExpiredPasses();

  const matched = isAppMatchingSelected(appId, store.selectedAppIds);
  if (!store.settings.detoxEnabled || !matched) {
    return;
  }

  const effectiveAppId = matched || appId;
  store.recordOpenAttempt(effectiveAppId);

  router.replace({
    pathname: '/detox',
    params: {
      targetPackageName: effectiveAppId,
      targetAppName: prettifyAppName(effectiveAppId),
    },
  });
}

export function handleDetoxClose(appId: string) {
  const store = useVoidStore.getState();
  // Clear any existing active session or bypass for this app so reopening will trigger detox
  store.clearInterceptedApp();
  clearDetoxDedupe();
  if (appId) {
    void clearPassExpiredFlag(appId);
    // Remove from active passes in store so next open requires detox
    try {
      const currentPasses = { ...store.activePasses };
      delete currentPasses[appId];
      useVoidStore.setState({ activePasses: currentPasses });
    } catch {}
  }
  if (Platform.OS === 'ios') {
    if (appId) {
      void stopIOSAntiScrollCountdown(appId);
    }
    try {
      router.replace('/(tabs)');
    } catch {}
  } else {
    handleExitToHome(appId);
  }
}

export async function handleDetoxPass(
  appId: string,
  reason?: string,
  overrideDurationMinutes?: number,
): Promise<boolean> {
  const store = useVoidStore.getState();

  const strictMode = store.isStrictModeActive(appId);
  if (strictMode) {
    return false;
  }

  const hasOverrideDuration =
    typeof overrideDurationMinutes === 'number' &&
    Number.isFinite(overrideDurationMinutes) &&
    overrideDurationMinutes > 0;
  const reasonRule = getOpeningReasonRule(reason, store.settings.openingReasonRules);
  const isNonBlockingReason = !hasOverrideDuration && reasonRule.mode === 'non_blocking';
  const isMessageSomeone =
    !isNonBlockingReason && (reason || '').trim().toLowerCase().includes('message');
  const durationMinutes = hasOverrideDuration
    ? overrideDurationMinutes
    : isMessageSomeone
    ? 1
    : (typeof store.getAppDuration === 'function' ? store.getAppDuration(appId) : store.settings.passDurationMinutes);

  if (isNonBlockingReason) {
    if (reasonRule.consumePass === true) {
      const success = store.recordPassed(appId);
      if (!success) {
        return false;
      }
    }

    store.clearInterceptedApp();
    clearDetoxDedupe();
    if (appId) await clearPassExpiredFlag(appId);

    if (Platform.OS === 'ios') {
      try {
        if (store.settings.antiScrollEnabled !== false) {
          await startIOSAntiScrollCountdown(
            appId,
            prettifyAppName(appId),
            durationMinutes,
            reason,
            reasonRule.consumePass !== true,
          );
        }
        await openExternalApp(appId);
        router.replace('/(tabs)');
      } catch (e) {
        console.error('iOS app launch failed:', e);
      }
    } else {
      try {
        await handleBypassAction(appId, durationMinutes, reason, {
          nonBlocking: true,
          extendMinutes: reasonRule.extendMinutes,
        });
      } catch (e) {
        console.error('Non-blocking bypass action failed:', e);
      }
    }
    return true;
  }

  if (isMessageSomeone) {
    // 'Message someone': does NOT consume a pass!
    // Start temporary 1-minute intentional session without deducting daily pass
    store.clearInterceptedApp();
    clearDetoxDedupe();
    if (appId) await clearPassExpiredFlag(appId);

    if (Platform.OS === 'ios') {
      try {
        if (store.settings.antiScrollEnabled !== false) {
          await startIOSAntiScrollCountdown(
            appId,
            prettifyAppName(appId),
            durationMinutes,
            reason,
            true,
          );
        }
        await openExternalApp(appId);
        router.replace('/(tabs)');
      } catch (e) {
        console.error('iOS app launch failed:', e);
      }
    } else {
      try {
        await handleBypassAction(appId, durationMinutes, reason);
        await enableAntiScroll(appId);
      } catch (e) {
        console.error('Bypass action failed:', e);
      }
    }
    return true;
  }

  const success = store.recordPassed(appId);
  if (!success) {
    return false;
  }

  store.clearInterceptedApp();
  clearDetoxDedupe();
  if (appId) void clearPassExpiredFlag(appId);

  if (Platform.OS === 'ios') {
    try {
      if (store.settings.antiScrollEnabled !== false) {
        await startIOSAntiScrollCountdown(
          appId,
          prettifyAppName(appId),
          durationMinutes,
          reason,
          false,
        );
      }
      await openExternalApp(appId);
      router.replace('/(tabs)');
    } catch (e) {
      console.error('iOS app launch failed:', e);
    }
  } else {
    try {
      if (hasOverrideDuration) {
        // User explicitly selected time on pass-expired screen: snooze anti-scroll for that duration
        await handleBypassActionWithAntiScrollSnooze(appId, durationMinutes);
      } else {
        await handleBypassAction(appId, durationMinutes, reason);
        await enableAntiScroll(appId);
      }
    } catch (e) {
      console.error('Bypass action failed:', e);
    }
  }

  return true;
}

export async function handleBreathingCompleted(appId: string): Promise<void> {
  const store = useVoidStore.getState();
  store.recordBreathingCompleted(appId);
}
