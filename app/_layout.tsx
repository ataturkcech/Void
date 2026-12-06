import '../global.css';
import React, { useEffect, useState } from 'react';
import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View, ActivityIndicator, StyleSheet, Text } from 'react-native';
import * as Linking from 'expo-linking';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useVoidFonts } from '../src/theme/useVoidFonts';
import { useVoidStore } from '../src/store/useVoidStore';
import { Design } from '../src/theme/design';
import { handleIncomingUrl, resolveInitialDetoxRoute, type DetoxRouteParams } from '../src/services/appShield';
import { AppBackground } from '../src/components/ui/AppBackground';
import { PermissionWatchdogGate } from '../src/components/ui/PermissionWatchdogGate';

const BOOT_TIMEOUT_MS = 2500;
const INTERVENTION_BOOT_TIMEOUT_MS = 300;
const ROUTE_READY_TIMEOUT_MS = 80;
const INTERVENTION_ROUTE_TIMEOUT_MS = 50;

export default function RootLayout() {
  const { loaded: fontsLoaded, error: fontsError } = useVoidFonts();
  const hydrated = useVoidStore((s) => s.hydrated);
  const [bootTimedOut, setBootTimedOut] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);
  const [initialRouteReady, setInitialRouteReady] = useState(false);
  const [initialDetoxParams, setInitialDetoxParams] = useState<DetoxRouteParams | null>(null);

  useEffect(() => {
    try {
      useVoidStore.persist.rehydrate();
    } catch (e: any) {
      setBootError('Rehydrate: ' + (e?.message || String(e)));
    }

    // Resolve deep link ASAP so intervention launches skip the tabs flash.
    let cancelled = false;
    Linking.getInitialURL()
      .then((url) => {
        if (cancelled || !url) return;
        try {
          const params = resolveInitialDetoxRoute(url);
          if (params) {
            setInitialDetoxParams(params);
            const targetPath = params.isAntiScroll === 'true' ? '/anti-scroll' : params.isPassExpired === 'true' ? '/pass-expired' : '/detox';
            try { router.replace({ pathname: targetPath as any, params: params as any }); } catch {}
          }
        } catch {}
      })
      .catch(() => {});

    const timeout = setTimeout(() => setBootTimedOut(true), BOOT_TIMEOUT_MS);
    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, []);

  useEffect(() => {
    try {
      const onUrl = ({ url }: { url: string }) => {
        try { void handleIncomingUrl(url); } catch {}
      };

      const subscription = Linking.addEventListener('url', onUrl);
      let isActive = true;

      if (!hydrated && !initialDetoxParams) {
        return () => {
          isActive = false;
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

      const routeReadyTimeout = setTimeout(() => {
        if (isActive) {
          setInitialRouteReady(true);
        }
      }, initialDetoxParams ? INTERVENTION_ROUTE_TIMEOUT_MS : ROUTE_READY_TIMEOUT_MS);

      if (!initialDetoxParams) {
        Linking.getInitialURL()
          .then((url) => {
            if (!isActive) return;
            if (url) {
              try {
                const params = resolveInitialDetoxRoute(url);
                if (params) {
                  setInitialDetoxParams(params);
                  const targetPath = params.isAntiScroll === 'true' ? '/anti-scroll' : params.isPassExpired === 'true' ? '/pass-expired' : '/detox';
                  try { router.replace({ pathname: targetPath as any, params: params as any }); } catch {}
                }
              } catch {}
            }
          })
          .catch(() => {})
          .finally(() => {
            if (isActive) {
              clearTimeout(routeReadyTimeout);
              setInitialRouteReady(true);
            }
          });
      } else {
        setInitialRouteReady(true);
      }

      return () => {
        isActive = false;
        clearTimeout(routeReadyTimeout);
        if (interval) clearInterval(interval);
        try { subscription.remove(); } catch {}
      };
    } catch (e: any) {
      setBootError('Init: ' + (e?.message || String(e)));
      setInitialRouteReady(true);
    }
  }, [hydrated, initialDetoxParams]);

  const isInterventionBoot = initialDetoxParams !== null;
  const bootReady = fontsLoaded || bootTimedOut;
  const storeReady = hydrated || bootTimedOut || isInterventionBoot;
  const routeReady = initialRouteReady || isInterventionBoot;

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
      <AppBackground />
      <Stack
        initialRouteName={initialRoute}
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' } }}
      >
        <Stack.Screen name="(tabs)" options={{ contentStyle: { backgroundColor: 'transparent' } }} />
        <Stack.Screen
          name="app-detail"
          options={{
            headerShown: false,
            animation: 'slide_from_right',
            contentStyle: { backgroundColor: 'transparent' },
          }}
        />
        <Stack.Screen
          name="app-stats"
          options={{
            headerShown: false,
            animation: 'slide_from_right',
            contentStyle: { backgroundColor: 'transparent' },
          }}
        />
        <Stack.Screen
          name="detox"
          initialParams={initialRoute === 'detox' ? (initialDetoxParams ?? undefined) : undefined}
          options={{
            presentation: 'fullScreenModal',
            animation: 'fade',
            gestureEnabled: false,
            contentStyle: { backgroundColor: '#080707' },
          }}
        />
        <Stack.Screen
          name="pass-expired"
          initialParams={initialRoute === 'pass-expired' ? (initialDetoxParams ?? undefined) : undefined}
          options={{
            presentation: 'fullScreenModal',
            animation: 'fade',
            gestureEnabled: false,
            contentStyle: { backgroundColor: '#080707' },
          }}
        />
        <Stack.Screen
          name="anti-scroll"
          initialParams={initialRoute === 'anti-scroll' ? (initialDetoxParams ?? undefined) : undefined}
          options={{
            presentation: 'fullScreenModal',
            animation: 'fade',
            gestureEnabled: false,
            contentStyle: { backgroundColor: '#080707' },
          }}
        />
      </Stack>
      <PermissionWatchdogGate suppressed={!!initialDetoxParams} />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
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
