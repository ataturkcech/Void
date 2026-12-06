import React, { useMemo, useEffect, useCallback, useState } from 'react';
import { useLocalSearchParams, router } from 'expo-router';
import { AppState, Alert } from 'react-native';
import { VoidScreen } from '../src/screens/VoidScreen';
import { useVoidStore } from '../src/store/useVoidStore';
import {
  handleDetoxClose,
  handleDetoxPass,
} from '../src/services/detoxFlow';
import { getTodayAttemptCount, clearPassExpiredFlag } from '../src/services/nativeVoid';
import { clearDetoxDedupe } from '../src/services/appShield';
import { getTodayString } from '../src/types/void';
import { isAppMatchingSelected } from '../src/services/installedApps';

export default function PassExpiredModal() {
  const params = useLocalSearchParams<{
    targetPackageName?: string;
    targetAppName?: string;
    appId?: string;
  }>();

  const targetPackageName =
    typeof params.targetPackageName === 'string' ? params.targetPackageName :
    typeof params.appId === 'string' ? params.appId : '';
  const targetAppName =
    typeof params.targetAppName === 'string' ? params.targetAppName :
    'app';

  const setInterceptedApp = useVoidStore((s) => s.setInterceptedApp);
  const getDailyPassesRemaining = useVoidStore((s) => s.getDailyPassesRemaining);
  const dailyPassHistory = useVoidStore((s) => s.dailyPassHistory);
  const appPassLimits = useVoidStore((s) => s.appPassLimits);
  const defaultPassLimit = useVoidStore((s) => s.settings.dailyPassLimit);
  const isStrictModeActive = useVoidStore((s) => s.isStrictModeActive);
  const breathingSeconds = useVoidStore((s) => s.settings.breathingSeconds);
  const _globalShowAlternatives = useVoidStore((s) => s.settings.showAlternatives);
  const _perAppAlternatives = useVoidStore((s) => s.perAppAlternatives);
  const getAppAlternatives = useVoidStore((s) => s.getAppAlternatives);
  const showAlternatives = useMemo(
    () => (targetPackageName ? getAppAlternatives(targetPackageName) : _globalShowAlternatives),
    [getAppAlternatives, targetPackageName, _globalShowAlternatives, _perAppAlternatives]
  );
  const hapticEnabled = useVoidStore((s) => s.settings.hapticFeedback);

  const [passesUsedReady, setPassesUsedReady] = useState<boolean>(false);
  const [passesUsedCount, setPassesUsedCount] = useState<number>(0);

  const detoxEnabled = useVoidStore((s) => s.settings.detoxEnabled);
  const selectedAppIds = useVoidStore((s) => s.selectedAppIds);
  const hydrated = useVoidStore((s) => s.hydrated);

  const matchedApp = isAppMatchingSelected(targetPackageName, selectedAppIds);
  const isInvalidApp = !targetPackageName || detoxEnabled === false || (hydrated && selectedAppIds.length > 0 && !matchedApp);

  useEffect(() => {
    if (isInvalidApp) {
      try { router.replace('/(tabs)'); } catch {}
    }
  }, [isInvalidApp]);

  useEffect(() => {
    if (targetPackageName) {
      void clearPassExpiredFlag(targetPackageName);
    }
    if (targetPackageName && targetAppName) {
      setInterceptedApp(targetPackageName, targetAppName);
    }

    let prevAppState = AppState.currentState;
    const subscription = AppState.addEventListener('change', (nextAppState) => {
      if (prevAppState === 'active' && nextAppState === 'background') {
        clearDetoxDedupe();
        useVoidStore.getState().clearInterceptedApp();
        try {
          router.replace('/(tabs)');
        } catch {}
      }
      prevAppState = nextAppState;
    });

    return () => {
      subscription.remove();
    };
  }, [targetPackageName, targetAppName, setInterceptedApp]);

  useEffect(() => {
    let cancelled = false;
    setPassesUsedReady(false);

    const fallbackPerApp = (() => {
      const state = useVoidStore.getState();
      const today = getTodayString();
      const todayEntry = state.dailyPassHistory.find((h) => h.date === today);
      return todayEntry?.passesUsedByApp?.[targetPackageName] ?? 0;
    })();

    if (!targetPackageName) {
      setPassesUsedCount(Math.max(fallbackPerApp, 1));
      setPassesUsedReady(true);
      return;
    }

    getTodayAttemptCount(targetPackageName)
      .then((_attempts) => {
        if (cancelled) return;
        setPassesUsedCount(Math.max(fallbackPerApp, 1));
        setPassesUsedReady(true);
      })
      .catch(() => {
        if (cancelled) return;
        setPassesUsedCount(Math.max(fallbackPerApp, 1));
        setPassesUsedReady(true);
      });

    return () => {
      cancelled = true;
    };
  }, [targetPackageName]);

  const passesRemaining = useMemo(
    () => getDailyPassesRemaining(targetPackageName),
    [getDailyPassesRemaining, targetPackageName, dailyPassHistory, appPassLimits, defaultPassLimit]
  );

  const _strictEnabled = useVoidStore((s) => s.settings.strictMode);
  const _perAppStrict = useVoidStore((s) => s.perAppStrictMode);
  const _perAppSleep = useVoidStore((s) => s.perAppSleepSchedule);
  const _focusSchedule = useVoidStore((s) => s.focusSchedule);
  const strictMode = useMemo(
    () => isStrictModeActive(targetPackageName),
    [isStrictModeActive, targetPackageName, _strictEnabled, _perAppStrict, _perAppSleep, _focusSchedule],
  );

  const handleGrantPass = useCallback(async (): Promise<boolean> => {
    const ok = await handleDetoxPass(targetPackageName);
    if (!ok) {
      setTimeout(() => {
        Alert.alert(
          'No passes remaining',
          "You've used all passes for today. This is part of the structure.\n\nClose the app or take one of the mindful alternatives.",
          [{ text: 'Got it' }]
        );
      }, 50);
    }
    return ok;
  }, [targetPackageName]);

  const onCloseApp = useCallback(() => handleDetoxClose(targetPackageName), [targetPackageName]);

  const displayPassCount = passesUsedReady && passesUsedCount > 0 ? passesUsedCount : 1;

  if (isInvalidApp) {
    return null;
  }

  return (
    <VoidScreen
      key={`${targetPackageName}-expired`}
      isPassExpired={true}
      isNewOpen={false}
      packageName={targetPackageName}
      appName={targetAppName}
      openCount={displayPassCount}
      breathingSeconds={breathingSeconds}
      passesRemaining={passesRemaining}
      strictMode={strictMode}
      showAlternatives={showAlternatives}
      hapticEnabled={hapticEnabled}
      onCloseApp={onCloseApp}
      onGrantPass={handleGrantPass}
    />
  );
}
