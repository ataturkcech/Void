import React, { useMemo, useEffect, useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  TouchableOpacity,
  Vibration,
  Platform,
  AppState,
  useWindowDimensions,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, router } from 'expo-router';
import { VoidScreen } from '../src/screens/VoidScreen';
import { VoidIcon } from '../src/components/ui/VoidIcon';
import { VoidSlideButton } from '../src/components/ui/VoidSlideButton';
import { VoidDialogModal } from '../src/components/ui/VoidDialogModal';
import { EnjoyTheLoopOverlay, useEnjoyLoopTransition } from '../src/components/ui/EnjoyTheLoopOverlay';
import { Design } from '../src/theme/voidTheme';
import { useVoidStore } from '../src/store/useVoidStore';
import {
  handleDetoxClose,
  handleDetoxPass,
} from '../src/services/detoxFlow';
import { getTodayAttemptCount, clearPassExpiredFlag } from '../src/services/nativeVoid';
import { clearDetoxDedupe } from '../src/services/appShield';
import { getTodayString } from '../src/types/void';
import { isAppMatchingSelected } from '../src/services/installedApps';

const VOID_BLACK = '#080707';
const VOID_SILVER = '#FCFBFD';
const VOID_RING_SOFT = 'rgba(237, 241, 248, 0.2)';
const VOID_TEXT_MUTED = '#A6A1A1';

const TIME_OPTIONS = [1, 3, 5, 10, 15];

export default function PassExpiredModal() {
  const [dialogState, setDialogState] = useState<{ title: string; body: string } | null>(null);
  const [step, setStep] = useState<'expired' | 'select-duration'>('expired');
  const [selectedMinutes, setSelectedMinutes] = useState<number>(5);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const params = useLocalSearchParams<{
    targetPackageName?: string;
    targetAppName?: string;
    appId?: string;
    initialStep?: string;
  }>();

  const targetPackageName =
    typeof params.targetPackageName === 'string' ? params.targetPackageName :
    typeof params.appId === 'string' ? params.appId : '';
  const targetAppName =
    typeof params.targetAppName === 'string' ? params.targetAppName :
    'app';
  const initialStep =
    params.initialStep === 'select-duration' ? 'select-duration' : 'expired';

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

  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const isCompactHeight = height < 700;
  const horizontalPad = width < 360 ? 18 : 26;
  const titleFontSize = Math.min(30, Math.max(24, Math.round(width * 0.078)));
  const titleLineHeight = Math.round(titleFontSize * 1.26);
  const topInset = Math.max(insets.top, Platform.OS === 'android' ? 28 : 0);
  const bottomInset = Math.max(insets.bottom, Platform.OS === 'android' ? 12 : 0);

  const {
    isTransitioning,
    contentFadeStyle,
    loopTextStyle,
    runEnjoyLoopSequence,
  } = useEnjoyLoopTransition();

  const step2Opacity = useSharedValue(0);
  const step2TranslateY = useSharedValue(10);

  useEffect(() => {
    if (step === 'select-duration') {
      step2Opacity.value = 0;
      step2TranslateY.value = 10;
      const ease = Easing.bezier(0.22, 1, 0.36, 1);
      step2Opacity.value = withTiming(1, { duration: 280, easing: ease });
      step2TranslateY.value = withTiming(0, { duration: 280, easing: ease });
    }
  }, [step, step2Opacity, step2TranslateY]);

  const step2AnimStyle = useAnimatedStyle(() => ({
    opacity: step2Opacity.value,
    transform: [{ translateY: step2TranslateY.value }],
  }));

  useEffect(() => {
    if (isInvalidApp) {
      try { router.replace('/(tabs)'); } catch {}
    }
  }, [isInvalidApp]);

  useEffect(() => {
    setStep(initialStep);
    setIsSubmitting(false);
  }, [targetPackageName, initialStep]);

  useEffect(() => {
    if (targetPackageName) {
      void clearPassExpiredFlag(targetPackageName);
    }
    if (targetPackageName && targetAppName) {
      setInterceptedApp(targetPackageName, targetAppName);
    }

    let prevAppState = AppState.currentState;
    let bgResetTimer: ReturnType<typeof setTimeout> | null = null;
    const subscription = AppState.addEventListener('change', (nextAppState) => {
      if (nextAppState === 'active' && bgResetTimer) {
        clearTimeout(bgResetTimer);
        bgResetTimer = null;
      }
      if (prevAppState === 'active' && nextAppState === 'background') {
        clearDetoxDedupe();
        useVoidStore.getState().clearInterceptedApp();
        bgResetTimer = setTimeout(() => {
          if (AppState.currentState !== 'active') {
            try { router.replace('/(tabs)'); } catch {}
          }
        }, 250);
      }
      prevAppState = nextAppState;
    });

    return () => {
      if (bgResetTimer) clearTimeout(bgResetTimer);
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
  const _perAppFocusSchedule = useVoidStore((s) => s.perAppFocusSchedule);
  const _perAppSleepConfig = useVoidStore((s) => s.perAppSleepConfig);
  const _focusSchedule = useVoidStore((s) => s.focusSchedule);
  const strictMode = useMemo(
    () => isStrictModeActive(targetPackageName),
    [isStrictModeActive, targetPackageName, _strictEnabled, _perAppStrict, _perAppSleep, _perAppFocusSchedule, _perAppSleepConfig, _focusSchedule],
  );

  // Screen 1 -> Screen 2: check pass availability first, then advance to duration selector
  const handleAdvanceToDuration = useCallback(async (): Promise<boolean> => {
    if (strictMode || passesRemaining <= 0) {
      setTimeout(() => {
        setDialogState({
          title: 'No passes remaining',
          body: "You've used all passes for today. This is part of the structure.\n\nClose the app or take one of the mindful alternatives.",
        });
      }, 50);
      return false;
    }
    setStep('select-duration');
    return true;
  }, [strictMode, passesRemaining]);

  const handleConfirmSelectedMinutes = useCallback(async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    if (hapticEnabled) {
      try { Vibration.vibrate(25); } catch {}
    }

    const ok = await handleDetoxPass(targetPackageName, undefined, selectedMinutes);
    if (!ok) {
      setIsSubmitting(false);
      setTimeout(() => {
        setDialogState({
          title: 'No passes remaining',
          body: "You've used all passes for today. This is part of the structure.\n\nClose the app or take one of the mindful alternatives.",
        });
      }, 50);
    }
  }, [isSubmitting, hapticEnabled, targetPackageName, selectedMinutes]);

  const handleSlideConfirmDuration = useCallback(async () => {
    if (isSubmitting) return;
    await runEnjoyLoopSequence(() => handleConfirmSelectedMinutes());
  }, [isSubmitting, runEnjoyLoopSequence, handleConfirmSelectedMinutes]);

  const onCloseApp = useCallback(() => handleDetoxClose(targetPackageName), [targetPackageName]);

  const displayPassCount = passesUsedReady && passesUsedCount > 0 ? passesUsedCount : 1;

  if (isInvalidApp) {
    return null;
  }

  return (
    <>
      {step === 'expired' ? (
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
          onGrantPass={handleAdvanceToDuration}
        />
      ) : (
        <View style={styles.container}>
          <StatusBar hidden={true} />
          <Animated.View
            needsOffscreenAlphaCompositing
            style={[
              styles.content,
              {
                paddingHorizontal: horizontalPad,
                paddingTop: Math.max(topInset + (isCompactHeight ? 10 : 18), isCompactHeight ? 18 : 30),
                paddingBottom: Math.max(bottomInset + (isCompactHeight ? 12 : 20), isCompactHeight ? 16 : 26),
              },
              step2AnimStyle,
              contentFadeStyle,
            ]}
            pointerEvents={isTransitioning ? 'none' : 'auto'}
          >
            <View style={styles.heroSection}>
              <View style={styles.statWrap}>
                <Text
                  maxFontSizeMultiplier={1.15}
                  style={[styles.statTitle, { fontSize: titleFontSize, lineHeight: titleLineHeight }]}
                >
                  How many minutes do you want?
                </Text>
                <Text maxFontSizeMultiplier={1.15} style={styles.subheadingText}>
                  Choose how long to stay in{' '}
                  <Text style={styles.appNameHighlight}>{targetAppName}</Text>
                </Text>
              </View>
            </View>

            <View
              style={[
                styles.actions,
                { paddingBottom: Math.max(bottomInset, 10) },
              ]}
            >
              <View style={styles.buttonStack}>
                {/* Time Selection Pills */}
                <View style={styles.timePillsWrap}>
                  <View style={styles.timePillsRow}>
                    {TIME_OPTIONS.map((mins) => {
                      const isSelected = selectedMinutes === mins;
                      return (
                        <Pressable
                          key={mins}
                          onPress={() => {
                            if (hapticEnabled) {
                              try { Vibration.vibrate(10); } catch {}
                            }
                            setSelectedMinutes(mins);
                          }}
                          style={[styles.timePill, isSelected && styles.timePillSelected]}
                          accessibilityRole="button"
                          accessibilityLabel={`${mins} minutes`}
                        >
                          <Text
                            numberOfLines={1}
                            style={[styles.timePillText, isSelected && styles.timePillTextSelected]}
                          >
                            {mins}m
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <View style={styles.buttonCol}>
                  <TouchableOpacity
                    onPress={onCloseApp}
                    disabled={isSubmitting}
                    activeOpacity={0.85}
                    style={styles.primaryButton}
                    accessibilityRole="button"
                    accessibilityLabel="Close the app"
                  >
                    <VoidIcon name="home" size={16} color={VOID_BLACK} />
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.85}
                      maxFontSizeMultiplier={1.15}
                      style={styles.primaryButtonText}
                    >
                      Close the app
                    </Text>
                  </TouchableOpacity>

                  <VoidSlideButton
                    label={`Slide to continue (${selectedMinutes}m)`}
                    disabled={isSubmitting}
                    hapticEnabled={hapticEnabled}
                    onConfirm={handleSlideConfirmDuration}
                  />
                </View>
              </View>
            </View>
          </Animated.View>
          <EnjoyTheLoopOverlay animatedStyle={loopTextStyle} />
        </View>
      )}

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

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: VOID_BLACK,
  },
  content: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 26,
  },
  heroSection: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 22,
    minHeight: 0,
  },
  statWrap: {
    width: '100%',
    maxWidth: 340,
    alignItems: 'center',
    gap: 12,
  },
  statTitle: {
    width: '100%',
    color: VOID_SILVER,
    fontFamily: Design.fonts.semibold,
    fontSize: 30,
    lineHeight: 38,
    letterSpacing: -0.8,
    textAlign: 'center',
    includeFontPadding: false,
  },
  appNameHighlight: {
    color: VOID_SILVER,
  },
  subheadingText: {
    width: '100%',
    color: VOID_TEXT_MUTED,
    fontFamily: Design.fonts.medium,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    maxWidth: 300,
    includeFontPadding: false,
  },
  actions: {
    width: '100%',
    maxWidth: 398,
    alignSelf: 'center',
  },
  buttonStack: {
    gap: 18,
  },
  timePillsWrap: {
    width: '100%',
    alignItems: 'center',
    gap: 10,
  },
  timePillsRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  timePill: {
    flex: 1,
    paddingHorizontal: 8,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: VOID_RING_SOFT,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  timePillSelected: {
    backgroundColor: VOID_SILVER,
    borderColor: VOID_SILVER,
  },
  timePillText: {
    color: VOID_TEXT_MUTED,
    fontFamily: Design.fonts.semibold,
    fontSize: 13.5,
    includeFontPadding: false,
  },
  timePillTextSelected: {
    color: VOID_BLACK,
  },
  buttonCol: {
    gap: 12,
  },
  primaryButton: {
    height: 54,
    borderRadius: 999,
    backgroundColor: VOID_SILVER,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    gap: 8,
  },
  primaryButtonText: {
    color: VOID_BLACK,
    fontFamily: Design.fonts.semibold,
    fontSize: 15,
    letterSpacing: -0.1,
    includeFontPadding: false,
    flexShrink: 1,
  },
});
