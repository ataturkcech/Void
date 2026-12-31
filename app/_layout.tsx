import '../global.css';
import React, { useEffect, useRef, useState } from 'react';
import { Stack, router, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View, ActivityIndicator, StyleSheet, Text, TextInput, DeviceEventEmitter } from 'react-native';

// Cap extreme system font scaling globally so pill/button/chip labels never truncate on Android
const TextWithDefaults = Text as typeof Text & { defaultProps?: { maxFontSizeMultiplier?: number } };
TextWithDefaults.defaultProps = { ...(TextWithDefaults.defaultProps ?? {}), maxFontSizeMultiplier: 1.2 };
const TextInputWithDefaults = TextInput as typeof TextInput & { defaultProps?: { maxFontSizeMultiplier?: number } };
TextInputWithDefaults.defaultProps = { ...(TextInputWithDefaults.defaultProps ?? {}), maxFontSizeMultiplier: 1.2 };
import { BlurTargetView } from 'expo-blur';
import * as Linking from 'expo-linking';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useVoidFonts } from '../src/theme/useVoidFonts';
import { useVoidStore } from '../src/store/useVoidStore';
import { useBlurTargetStore } from '../src/store/useBlurTargetStore';
import { Design } from '../src/theme/design';
import { handleIncomingUrl, resolveInitialDetoxRoute, type DetoxRouteParams } from '../src/services/appShield';
import { AppBackground } from '../src/components/ui/AppBackground';
import { PermissionWatchdogGate } from '../src/components/ui/PermissionWatchdogGate';
import { BottomSheetPortalHost } from '../src/components/ui/VoidBottomSheet';
import { VoidDialogHost } from '../src/components/ui/VoidDialogModal';
import {
  getSyncInterventionLaunchParams,
  clearCurrentInterventionIntent,
  type SyncInterventionLaunchParams,
} from '../src/services/nativeVoid';

const BOOT_TIMEOUT_MS = 2500;
const INTERVENTION_BOOT_TIMEOUT_MS = 300;
const INITIAL_URL_TIMEOUT_MS = 450;

export default function RootLayout() {
  const rootBlurTargetRef = useRef<View | null>(null);
  const segments = useSegments();
  const [syncIntervention] = useState<SyncInterventionLaunchParams | null>(
    () => getSyncInterventionLaunchParams()
  );
  const { loaded: fontsLoaded, error: fontsError } = useVoidFonts();
  const hydrated = useVoidStore((s) => s.hydrated);
  const [bootTimedOut, setBootTimedOut] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);
  const [initialUrlChecked, setInitialUrlChecked] = useState(() => syncIntervention !== null);
  const [interventionCurtain, setInterventionCurtain] = useState(false);
  const [initialDetoxParams, setInitialDetoxParams] = useState<DetoxRouteParams | null>(() => {
    if (!syncIntervention) return null;
    return {
      targetPackageName: syncIntervention.targetPackageName,
      targetAppName: syncIntervention.targetAppName,
      ...(syncIntervention.isPassExpired ? { isPassExpired: 'true' } : {}),
      ...(syncIntervention.isAntiScroll ? { isAntiScroll: 'true' } : {}),
      ...(syncIntervention.scrollCount ? { scrollCount: String(syncIntervention.scrollCount) } : {}),
    };
  });

  useEffect(() => {
    useBlurTargetStore.getState().setBlurTarget(rootBlurTargetRef);
    return () => {
      useBlurTargetStore.getState().setBlurTarget(undefined);
    };
  }, []);

  useEffect(() => {
    try {
      useVoidStore.persist.rehydrate();
    } catch (e: any) {
      setBootError('Rehydrate: ' + (e?.message || String(e)));
    }

    if (syncIntervention) {
      // Cold-start intervention: record open attempt once if detox, and clear intent extras
      // so a later normal app open doesn't re-read stale extras.
      clearCurrentInterventionIntent();
      if (syncIntervention.route === 'detox' && syncIntervention.targetPackageName) {
        try {
          useVoidStore.getState().recordOpenAttempt(syncIntervention.targetPackageName);
        } catch {}
      }
      return;
    }

    // Resolve deep link BEFORE mounting Stack so intervention launches never flash (tabs).
    let cancelled = false;
    const urlSafetyTimeout = setTimeout(() => {
      if (!cancelled) setInitialUrlChecked(true);
    }, INITIAL_URL_TIMEOUT_MS);

    Linking.getInitialURL()
      .then((url) => {
        if (cancelled || !url) return;
        try {
          const params = resolveInitialDetoxRoute(url);
          if (params) {
            setInitialDetoxParams(params);
          }
        } catch {}
      })
      .catch(() => {})
      .finally(() => {
        clearTimeout(urlSafetyTimeout);
        if (!cancelled) setInitialUrlChecked(true);
      });

    const timeout = setTimeout(() => setBootTimedOut(true), BOOT_TIMEOUT_MS);
    return () => {
      cancelled = true;
      clearTimeout(urlSafetyTimeout);
      clearTimeout(timeout);
    };
  }, []);

  // Warm-start intervention: immediately cover (tabs) with an opaque #080707 curtain
  // so Void home is never visible while router transitions to the intervention screen.
  useEffect(() => {
    let curtainTimer: ReturnType<typeof setTimeout> | null = null;
    const sub = DeviceEventEmitter.addListener('VoidInterventionIntent', () => {
      setInterventionCurtain(true);
      clearCurrentInterventionIntent();
      if (curtainTimer) clearTimeout(curtainTimer);
      curtainTimer = setTimeout(() => {
        setInterventionCurtain(false);
      }, 280);
    });
    return () => {
      sub.remove();
      if (curtainTimer) clearTimeout(curtainTimer);
    };
  }, []);

  // Drop the curtain as soon as the active route is an intervention screen
  useEffect(() => {
    const first = segments?.[0];
    if (first === 'detox' || first === 'pass-expired' || first === 'anti-scroll') {
      setInterventionCurtain(false);
    }
  }, [segments]);

  useEffect(() => {
    try {
      const onUrl = ({ url }: { url: string }) => {
        try { void handleIncomingUrl(url); } catch {}
      };

      const subscription = Linking.addEventListener('url', onUrl);

      if (!hydrated && !initialDetoxParams) {
        return () => {
          try { subscription.remove(); } catch {}
        };
      }

      if (hydrated) {
        useVoidStore.getState().pruneExpiredPasses();
        useVoidStore.getState().checkAndUnlockAchievements();
      }

      const interval = hydrated
        ? setInterval(() => {
            try { useVoidStore.getState().pruneExpiredPasses(); } catch {}
          }, 30_000)
        : null;

      return () => {
        if (interval) clearInterval(interval);
        try { subscription.remove(); } catch {}
      };
    } catch (e: any) {
      setBootError('Init: ' + (e?.message || String(e)));
      setInitialUrlChecked(true);
    }
  }, [hydrated, initialDetoxParams]);

  const isInterventionBoot = syncIntervention !== null || initialDetoxParams !== null;
  const bootReady = fontsLoaded || bootTimedOut || syncIntervention !== null;
  const storeReady = hydrated || bootTimedOut || isInterventionBoot;
  const routeReady = initialUrlChecked || isInterventionBoot;

  useEffect(() => {
    if (!isInterventionBoot) return;
    const t = setTimeout(() => setBootTimedOut(true), INTERVENTION_BOOT_TIMEOUT_MS);
    return () => clearTimeout(t);
  }, [isInterventionBoot]);

  const showLoading = !bootReady || !storeReady || (hydrated && !routeReady && !isInterventionBoot);
  const errorShown = fontsError || bootError;

  if (showLoading && !errorShown) {
    return (
      <SafeAreaProvider>
        <AppBackground />
        <View style={[styles.boot, isInterventionBoot && styles.bootIntervention]}>
          {!isInterventionBoot && (
            <>
              <ActivityIndicator color={Design.colors.accent} size="large" />
              <Text style={styles.bootText}>Void</Text>
            </>
          )}
        </View>
      </SafeAreaProvider>
    );
  }

  if (errorShown) {
    return (
      <SafeAreaProvider>
        <AppBackground />
        <View style={styles.boot}>
          <Text style={styles.bootError}>{String(errorShown)}</Text>
          <Text style={styles.bootText}>Void Fallback</Text>
        </View>
      </SafeAreaProvider>
    );
  }

  const initialRoute: string = initialDetoxParams
    ? (initialDetoxParams.isAntiScroll === 'true' ? 'anti-scroll' : initialDetoxParams.isPassExpired === 'true' ? 'pass-expired' : 'detox')
    : '(tabs)';

  return (
    <SafeAreaProvider>
      <StatusBar hidden={true} style="light" />
      <BlurTargetView ref={rootBlurTargetRef} style={styles.rootBlurTarget}>
        <AppBackground />
        <Stack
          initialRouteName={initialRoute}
          screenOptions={{
            headerShown: false,
            animation: 'fade',
            animationDuration: 320,
            contentStyle: { backgroundColor: 'transparent' },
          }}
        >
          <Stack.Screen name="(tabs)" options={{ contentStyle: { backgroundColor: 'transparent' } }} />
          <Stack.Screen
            name="app-detail"
            options={{
              headerShown: false,
              animation: 'fade',
              animationDuration: 320,
              contentStyle: { backgroundColor: 'transparent' },
            }}
          />
          <Stack.Screen
            name="app-stats"
            options={{
              headerShown: false,
              animation: 'fade',
              animationDuration: 320,
              contentStyle: { backgroundColor: 'transparent' },
            }}
          />
          <Stack.Screen
            name="detox"
            initialParams={initialRoute === 'detox' ? (initialDetoxParams ?? undefined) : undefined}
            options={{
              presentation: 'fullScreenModal',
              animation: 'none',
              gestureEnabled: false,
              contentStyle: { backgroundColor: '#080707' },
            }}
          />
          <Stack.Screen
            name="pass-expired"
            initialParams={initialRoute === 'pass-expired' ? (initialDetoxParams ?? undefined) : undefined}
            options={{
              presentation: 'fullScreenModal',
              animation: 'none',
              gestureEnabled: false,
              contentStyle: { backgroundColor: '#080707' },
            }}
          />
          <Stack.Screen
            name="anti-scroll"
            initialParams={initialRoute === 'anti-scroll' ? (initialDetoxParams ?? undefined) : undefined}
            options={{
              presentation: 'fullScreenModal',
              animation: 'none',
              gestureEnabled: false,
              contentStyle: { backgroundColor: '#080707' },
            }}
          />
        </Stack>
        <PermissionWatchdogGate suppressed={!!initialDetoxParams} />
      </BlurTargetView>
      <BottomSheetPortalHost />
      <VoidDialogHost />
      {interventionCurtain && (
        <View style={[StyleSheet.absoluteFill, styles.interventionCurtain]} pointerEvents="none" />
      )}
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  rootBlurTarget: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  boot: {
    flex: 1,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
  },
  bootIntervention: {
    backgroundColor: 'transparent',
  },
  interventionCurtain: {
    backgroundColor: '#080707',
    zIndex: 9999,
    elevation: 99,
  },
  bootText: {
    fontFamily: Design.fonts.bold,
    color: Design.colors.accent,
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: 6,
  },
  bootError: {
    fontFamily: Design.fonts.regular,
    color: Design.colors.danger,
    fontSize: 13,
    textAlign: 'center',
    paddingHorizontal: 24,
  },
});
