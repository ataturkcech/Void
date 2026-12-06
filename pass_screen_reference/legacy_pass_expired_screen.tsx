// @ts-nocheck
// Legacy Archive Copy of Pass Expired Screen (saved for zero-rebuild reference)
import React, { useMemo, useEffect, useCallback, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { VoidScreen } from '../src/screens/VoidScreen';
import { useVoidStore } from '../src/store/useVoidStore';
import {
  handleDetoxClose,
  handleDetoxPass,
} from '../src/services/detoxFlow';
import { getTodayAttemptCount, clearPassExpiredFlag } from '../src/services/nativeVoid';
import { Alert } from 'react-native';

export default function LegacyPassExpiredModal() {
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
  const isStrictModeActive = useVoidStore((s) => s.isStrictModeActive);
  const showAlternatives = useVoidStore((s) => s.settings.showAlternatives);
  const hapticEnabled = useVoidStore((s) => s.settings.hapticFeedback);

  const [passesUsedReady, setPassesUsedReady] = useState<boolean>(false);
  const [passesUsedCount, setPassesUsedCount] = useState<number>(0);

  useEffect(() => {
    if (targetPackageName) {
      void clearPassExpiredFlag(targetPackageName);
    }
    if (targetPackageName && targetAppName) {
      setInterceptedApp(targetPackageName, targetAppName);
    }
  }, [targetPackageName, targetAppName, setInterceptedApp]);

  useEffect(() => {
    let cancelled = false;
    setPassesUsedReady(false);

    const fallbackPerApp = (() => {
      const state = useVoidStore.getState();
      const today = new Date().toISOString().split('T')[0];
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
    [getDailyPassesRemaining, targetPackageName]
  );

  const strictMode = useMemo(() => isStrictModeActive(), [isStrictModeActive]);

  const handleGrantPass = useCallback(async (): Promise<boolean> => {
    const ok = await handleDetoxPass(targetPackageName);
    if (!ok) {
      setTimeout(() => {
        Alert.alert(
          'No passes remaining',
          'You\'ve used all passes for today. This is part of the structure.\n\nClose the app or take one of the mindful alternatives.',
          [{ text: 'Got it' }]
        );
      }, 50);
    }
    return ok;
  }, [targetPackageName]);

  const onCloseApp = useCallback(() => handleDetoxClose(targetPackageName), [targetPackageName]);

  const displayPassCount = passesUsedReady && passesUsedCount > 0 ? passesUsedCount : 1;

  return (
    <VoidScreen
      isPassExpired={true}
      appName={targetAppName}
      openCount={displayPassCount}
      passesRemaining={passesRemaining}
      strictMode={strictMode}
      showAlternatives={showAlternatives}
      hapticEnabled={hapticEnabled}
      onCloseApp={onCloseApp}
      onGrantPass={handleGrantPass}
    />
  );
}
