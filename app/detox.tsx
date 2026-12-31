import React, { useMemo, useEffect, useCallback, useState } from 'react';
import { useLocalSearchParams, router } from 'expo-router';
import { AppState } from 'react-native';
import { VoidScreen } from '../src/screens/VoidScreen';
import { VoidDialogModal } from '../src/components/ui/VoidDialogModal';
import { useVoidStore } from '../src/store/useVoidStore';
import {
  handleDetoxClose,
  handleDetoxPass,
  handleBreathingCompleted,
} from '../src/services/detoxFlow';
import { getTodayAttemptCount, getAttemptCountSince } from '../src/services/nativeVoid';
import { clearDetoxDedupe } from '../src/services/appShield';
import { getOpeningReasonRule, isFocusScheduleActiveForApp } from '../src/types/void';
import { defaultEngine } from '../src/services/adaptiveInterventionEngine';
import { isAppMatchingSelected } from '../src/services/installedApps';

export default function DetoxModal() {
  const [dialogState, setDialogState] = useState<{ title: string; body: string } | null>(null);

  const params = useLocalSearchParams<{
    targetPackageName?: string;
    targetAppName?: string;
    appId?: string;
    isPassExpired?: string;
  }>();

  const targetPackageName =
    typeof params.targetPackageName === 'string' ? params.targetPackageName :
    typeof params.appId === 'string' ? params.appId : '';
  const targetAppName =
    typeof params.targetAppName === 'string' ? params.targetAppName :
    'app';
  const isPassExpired = params.isPassExpired === 'true';

  const getAppDuration = useVoidStore((s) => s.getAppDuration);
  const perAppDurations = useVoidStore((s) => s.perAppDurations);
  const globalPassDurationMinutes = useVoidStore((s) => s.settings.passDurationMinutes);
  const passDurationMinutes = useMemo(
    () => (targetPackageName ? getAppDuration(targetPackageName) : globalPassDurationMinutes),
    [getAppDuration, targetPackageName, perAppDurations, globalPassDurationMinutes]
  );
  const breathingSeconds = useVoidStore((s) => s.settings.breathingSeconds);
  const setInterceptedApp = useVoidStore((s) => s.setInterceptedApp);
  const getDailyPassesRemaining = useVoidStore((s) => s.getDailyPassesRemaining);
  const dailyPassHistory = useVoidStore((s) => s.dailyPassHistory);
  const appPassLimits = useVoidStore((s) => s.appPassLimits);
  const defaultPassLimit = useVoidStore((s) => s.settings.dailyPassLimit);
  const recordInterventionEvent = useVoidStore((s) => s.recordInterventionEvent);
  const startIntentionalSession = useVoidStore((s) => s.startIntentionalSession);
  const extendIntentionalSession = useVoidStore((s) => s.extendIntentionalSession);
  const getIntentionalSessionState = useVoidStore((s) => s.getIntentionalSessionState);
  const recentEvents = useMemo(() => {
    if (!targetPackageName) return [];
    return useVoidStore.getState().getRecentEventsForApp(targetPackageName);
  }, [targetPackageName]);

  const _strictEnabled = useVoidStore((s) => s.settings.strictMode);
  const _perAppStrict = useVoidStore((s) => s.perAppStrictMode);
  const _perAppSleep = useVoidStore((s) => s.perAppSleepSchedule);
  const _perAppFocusSchedule = useVoidStore((s) => s.perAppFocusSchedule);
  const _perAppSleepConfig = useVoidStore((s) => s.perAppSleepConfig);
  const _focusSchedule = useVoidStore((s) => s.focusSchedule);
  const _protectedAppIds = useVoidStore((s) => s.selectedAppIds);
  const isStrictModeActive = useVoidStore((s) => s.isStrictModeActive);
  const strictMode = useMemo<boolean>(() => {
    return isStrictModeActive(targetPackageName);
  }, [isStrictModeActive, targetPackageName, _strictEnabled, _perAppStrict, _perAppSleep, _perAppFocusSchedule, _perAppSleepConfig, _focusSchedule, _protectedAppIds]);

  const _globalShowDetails = useVoidStore((s) => s.settings.showAlternatives);
  const _perAppAlternatives = useVoidStore((s) => s.perAppAlternatives);
  const getAppAlternatives = useVoidStore((s) => s.getAppAlternatives);
  const showAlternatives = useMemo(
    () => (targetPackageName ? getAppAlternatives(targetPackageName) : _globalShowDetails),
    [getAppAlternatives, targetPackageName, _globalShowDetails, _perAppAlternatives]
  );
  const hapticEnabled = useVoidStore((s) => s.settings.hapticFeedback);

  const storeOpensTodayFallback = useVoidStore.getState().getOpensToday(targetPackageName);
  const storeOpens30mFallback = useVoidStore.getState().getOpensLast30Min(targetPackageName);
  const storeOpens20mFallback = useVoidStore.getState().getOpensInWindow(targetPackageName, 20 * 60 * 1000);
  const [opensState, setOpensState] = useState<{ count: number; ready: boolean }>(() => ({
    count: Math.max(1, storeOpensTodayFallback),
    ready: true,
  }));
  const [opens30MinState, setOpens30MinState] = useState<number>(() => Math.max(1, storeOpens30mFallback));
  const [opens20MinState, setOpens20MinState] = useState<number>(() => Math.max(1, storeOpens20mFallback));

  const behaviorType = useMemo(() => {
    return defaultEngine.classifyBehavior(
      targetPackageName,
      recentEvents,
      false
    );
  }, [targetPackageName, recentEvents]);

  const sessionState = useMemo(() => {
    return getIntentionalSessionState(targetPackageName);
  }, [getIntentionalSessionState, targetPackageName]);

  const interventionLevel = useMemo(() => {
    return defaultEngine.evaluateInterventionLevel(
      targetPackageName,
      recentEvents,
      strictMode,
      Date.now(),
      { opensIn30m: opens30MinState, opensIn20m: opens20MinState }
    );
  }, [targetPackageName, recentEvents, strictMode, opens30MinState, opens20MinState]);

  const detoxEnabled = useVoidStore((s) => s.settings.detoxEnabled);
  const selectedAppIds = useVoidStore((s) => s.selectedAppIds);
  const hydrated = useVoidStore((s) => s.hydrated);

  const matchedApp = isAppMatchingSelected(targetPackageName, selectedAppIds);
  const isInvalidApp = !targetPackageName || detoxEnabled === false || (hydrated && selectedAppIds.length > 0 && !matchedApp);

  useEffect(() => {
    if (isInvalidApp) {
      try { router.replace('/(tabs)'); } catch {}
    } else if (isPassExpired && targetPackageName) {
      try {
        router.replace({
          pathname: '/pass-expired',
          params: { targetPackageName, targetAppName },
        });
      } catch {}
    }
  }, [isInvalidApp, isPassExpired, targetPackageName, targetAppName]);

  useEffect(() => {
    if (targetPackageName && targetAppName) {
      setInterceptedApp(targetPackageName, targetAppName);
    }

    let prevAppState = AppState.currentState;
    let bgResetTimer: ReturnType<typeof setTimeout> | null = null;
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && bgResetTimer) {
        clearTimeout(bgResetTimer);
        bgResetTimer = null;
      }
      if (prevAppState === 'active' && nextState === 'background') {
        clearDetoxDedupe();
        useVoidStore.getState().clearInterceptedApp();
        bgResetTimer = setTimeout(() => {
          if (AppState.currentState !== 'active') {
            try { router.replace('/(tabs)'); } catch {}
          }
        }, 250);
      }
      prevAppState = nextState;
    });

    return () => {
      if (bgResetTimer) clearTimeout(bgResetTimer);
      subscription.remove();
    };
  }, [targetPackageName, targetAppName, setInterceptedApp]);

  useEffect(() => {
    let cancelled = false;
    const storeState = useVoidStore.getState();
    const fallbackToday = storeState.getOpensToday(targetPackageName);
    const fallback30m = storeState.getOpensLast30Min(targetPackageName);
    const fallback20m = storeState.getOpensInWindow(targetPackageName, 20 * 60 * 1000);
    const now = Date.now();
    const cutoff30m = now - 30 * 60 * 1000;
    const cutoff20m = now - 20 * 60 * 1000;

    const failsafe = setTimeout(() => {
      if (!cancelled) {
        cancelled = true;
        setOpensState({ count: Math.max(1, fallbackToday), ready: true });
        setOpens30MinState(Math.max(1, fallback30m));
        setOpens20MinState(Math.max(1, fallback20m));
      }
    }, 800);

    if (!targetPackageName) {
      clearTimeout(failsafe);
      setOpensState({ count: Math.max(1, fallbackToday), ready: true });
      setOpens30MinState(Math.max(1, fallback30m));
      setOpens20MinState(Math.max(1, fallback20m));
      return;
    }

    Promise.all([
      getTodayAttemptCount(targetPackageName).catch(() => fallbackToday),
      getAttemptCountSince(targetPackageName, cutoff30m).catch(() => fallback30m),
      getAttemptCountSince(targetPackageName, cutoff20m).catch(() => fallback20m),
    ])
      .then(([countToday, count30m, count20m]) => {
        if (cancelled) return;
        clearTimeout(failsafe);
        const realCountToday = typeof countToday === 'number' && Number.isFinite(countToday) ? countToday : fallbackToday;
        const realCount30m = typeof count30m === 'number' && Number.isFinite(count30m) ? count30m : fallback30m;
        const realCount20m = typeof count20m === 'number' && Number.isFinite(count20m) ? count20m : fallback20m;

        setOpensState({
          count: Math.max(1, Math.max(realCountToday, fallbackToday)),
          ready: true,
        });
        setOpens30MinState(Math.max(1, Math.max(realCount30m, fallback30m)));
        setOpens20MinState(Math.max(1, Math.max(realCount20m, fallback20m)));
      })
      .catch(() => {
        if (cancelled) return;
        clearTimeout(failsafe);
        setOpensState({ count: Math.max(1, fallbackToday), ready: true });
        setOpens30MinState(Math.max(1, fallback30m));
        setOpens20MinState(Math.max(1, fallback20m));
      });

    return () => {
      cancelled = true;
      clearTimeout(failsafe);
    };
  }, [targetPackageName]);

  const passesRemaining = useMemo(
    () => getDailyPassesRemaining(targetPackageName),
    [getDailyPassesRemaining, targetPackageName, dailyPassHistory, appPassLimits, defaultPassLimit]
  );

  const handleGrantPass = useCallback(async (reason?: string): Promise<boolean> => {
    const cutoff30m = Date.now() - 30 * 60 * 1000;
    const storeCount30m = useVoidStore.getState().getOpensLast30Min(targetPackageName);
    let nativeCount30m = 0;
    try {
      nativeCount30m = await getAttemptCountSince(targetPackageName, cutoff30m);
    } catch {}
    const currentOpens30m = Math.max(nativeCount30m, storeCount30m, opens30MinState);

    // Strict bypass prevention: if 4+ openings in last 30 minutes, intention selection is mandatory
    if (currentOpens30m >= 4 && (!reason || !reason.trim())) {
      setTimeout(() => {
        setDialogState({
          title: 'Intention Selection Required',
          body: 'You have opened this app 4 or more times in the last 30 minutes. Please select what you are here to do to continue.',
        });
      }, 50);
      return false;
    }

    const reasonRule = getOpeningReasonRule(reason, useVoidStore.getState().settings.openingReasonRules);
    const isNonBlockingReason = reasonRule.mode === 'non_blocking';
    const isMessageSomeone = !isNonBlockingReason && (reason || '').trim().toLowerCase().includes('message');
    const effectiveDuration = isMessageSomeone ? 1 : passDurationMinutes;

    const ok = await handleDetoxPass(targetPackageName, reason);
    if (ok) {
      if (isMessageSomeone) {
        // Create 1-minute intentional session without pass limit deduction
        useVoidStore.getState().startIntentionalSession(targetPackageName, 1, reason);
      } else {
        startIntentionalSession(targetPackageName, passDurationMinutes, reason);
      }
    }

    recordInterventionEvent({
      packageName: targetPackageName,
      timestamp: Date.now(),
      interventionLevel,
      dismissed: false,
      continued: ok,
      passRequested: !isMessageSomeone && (!isNonBlockingReason || reasonRule.consumePass === true),
      passDurationMinutes: effectiveDuration,
      passExpired: false,
      passExtendedCount: sessionState?.extensionCount || 0,
      estimatedDuration: effectiveDuration,
      behaviorType: 'INTENTIONAL',
      reason,
      result: ok ? 'PASSED' : 'CANCELLED',
    });

    if (!ok) {
      setTimeout(() => {
        setDialogState({
          title: 'No passes remaining',
          body: 'You\'ve used all passes for today. This is part of the structure.\n\nClose the app or take one of the mindful alternatives.',
        });
      }, 50);
    }
    return ok;
  }, [
    targetPackageName,
    passDurationMinutes,
    interventionLevel,
    sessionState,
    opens30MinState,
    recordInterventionEvent,
    startIntentionalSession,
  ]);

  const handleExtend = useCallback(async (extensionMinutes: number) => {
    const ok = await handleDetoxPass(targetPackageName);
    if (!ok) {
      setTimeout(() => {
        setDialogState({
          title: 'Cannot extend session',
          body: 'No passes remaining or Strict Mode is active.',
        });
      }, 50);
      return;
    }

    const res = extendIntentionalSession(targetPackageName, extensionMinutes);

    recordInterventionEvent({
      packageName: targetPackageName,
      timestamp: Date.now(),
      interventionLevel,
      dismissed: false,
      continued: true,
      passRequested: true,
      passDurationMinutes: extensionMinutes,
      passExpired: false,
      passExtendedCount: res.extensionCount,
      estimatedDuration: extensionMinutes,
      behaviorType: 'PASS_USAGE',
      result: 'EXTENDED',
    });
  }, [
    targetPackageName,
    interventionLevel,
    extendIntentionalSession,
    recordInterventionEvent,
  ]);

  const onCloseApp = useCallback((reason?: string) => {
    recordInterventionEvent({
      packageName: targetPackageName,
      timestamp: Date.now(),
      interventionLevel,
      dismissed: true,
      continued: false,
      passRequested: false,
      passDurationMinutes,
      passExpired: isPassExpired,
      passExtendedCount: sessionState?.extensionCount || 0,
      estimatedDuration: passDurationMinutes,
      behaviorType,
      reason,
      result: 'CLOSED',
    });

    handleDetoxClose(targetPackageName);
  }, [
    targetPackageName,
    passDurationMinutes,
    isPassExpired,
    interventionLevel,
    behaviorType,
    sessionState,
    recordInterventionEvent,
  ]);

  const onBreathingComplete = useCallback(() => handleBreathingCompleted(targetPackageName), [targetPackageName]);

  const displayedOpenCount = opensState.ready && opensState.count > 0 ? opensState.count : 1;

  if (isInvalidApp) {
    return null;
  }

  return (
    <>
      <VoidScreen
        key={`${targetPackageName}-${isPassExpired}`}
        isPassExpired={isPassExpired}
        isNewOpen={true}
        packageName={targetPackageName}
        appName={targetAppName}
        openCount={displayedOpenCount}
        opensIn30Min={opens30MinState}
        opensIn20Min={opens20MinState}
        passDurationMinutes={passDurationMinutes}
        breathingSeconds={breathingSeconds}
        passesRemaining={passesRemaining}
        strictMode={strictMode}
        showAlternatives={showAlternatives}
        hapticEnabled={hapticEnabled}
        interventionLevel={interventionLevel}
        extensionCount={sessionState?.extensionCount || 0}
        onCloseApp={onCloseApp}
        onGrantPass={handleGrantPass}
        onExtendSession={handleExtend}
        onBreathingComplete={onBreathingComplete}
      />
      <VoidDialogModal
        visible={!!dialogState}
        title={dialogState?.title ?? ''}
        body={dialogState?.body ?? ''}
        onDismiss={() => setDialogState(null)}
        actions={[{ label: 'Got it', tone: 'primary', onPress: () => setDialogState(null) }]}
      />
    </>
  );
}
