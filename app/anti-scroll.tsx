import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react';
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
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withDelay,
  Easing,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, router } from 'expo-router';
import { VoidIcon } from '../src/components/ui/VoidIcon';
import { VoidSlideButton } from '../src/components/ui/VoidSlideButton';
import { EnjoyTheLoopOverlay, useEnjoyLoopTransition } from '../src/components/ui/EnjoyTheLoopOverlay';
import { Design } from '../src/theme/voidTheme';
import { useVoidStore } from '../src/store/useVoidStore';
import {
  handleExitToHome,
  resetScrollCount,
  setAntiScrollTimer,
} from '../src/services/nativeVoid';
import { clearDetoxDedupe } from '../src/services/appShield';
import { getPlayfulReminderQuestion } from '../src/services/antiScrollReminder';
import { openExternalApp } from '../src/services/appLauncher';
import { isAppMatchingSelected } from '../src/services/installedApps';

export { getPlayfulReminderQuestion };

const VOID_BLACK = '#080707';
const VOID_SILVER = '#FCFBFD';
const VOID_RING_SOFT = 'rgba(237, 241, 248, 0.2)';
const VOID_TEXT_MUTED = '#A6A1A1';
const VOID_TEXT_SOFT = 'rgba(166, 161, 161, 0.5)';

const TIME_OPTIONS = [1, 3, 5, 10, 15];

export const INTENTION_PRESETS = [
  'Message someone',
  'Check a notification',
  'Post something specific',
  'Watch 1 video',
  'Search for information',
];

export default function AntiScrollModal() {
  const params = useLocalSearchParams<{
    targetPackageName?: string;
    targetAppName?: string;
    appId?: string;
    scrollCount?: string;
  }>();

  const targetPackageName =
    typeof params.targetPackageName === 'string' ? params.targetPackageName :
    typeof params.appId === 'string' ? params.appId : '';
  const targetAppName =
    typeof params.targetAppName === 'string' ? params.targetAppName : 'app';

  const perAppMaxScroll = useVoidStore((s) => s.getAppAntiScroll(targetPackageName));
  const parsedScrollParam =
    typeof params.scrollCount === 'string' ? parseInt(params.scrollCount, 10) : NaN;
  const actualScrollCount =
    !isNaN(parsedScrollParam) && parsedScrollParam > 0 ? parsedScrollParam : perAppMaxScroll;

  const userIntention =
    useVoidStore((s) => s.lastAppIntentions?.[targetPackageName]) ||
    useVoidStore((s) => s.activeIntentionalSessions?.[targetPackageName]?.reason) ||
    '';

  const hapticEnabled = useVoidStore((s) => s.settings.hapticFeedback);
  const breathingSeconds = useVoidStore((s) => s.settings.breathingSeconds);

  const [selectedMinutes, setSelectedMinutes] = useState<number>(5);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [actionsUnlocked, setActionsUnlocked] = useState<boolean>(() => Math.max(0, Math.floor(breathingSeconds)) <= 0);
  const [isButtonsReversed, setIsButtonsReversed] = useState<boolean>(() => Math.random() < 0.5);
  const isMessageSomeone = userIntention.trim().toLowerCase().includes('message');
  const {
    isTransitioning,
    contentFadeStyle,
    loopTextStyle,
    runEnjoyLoopSequence,
  } = useEnjoyLoopTransition();

  const antiScrollEnabled = useVoidStore((s) => s.settings.antiScrollEnabled);
  const selectedAppIds = useVoidStore((s) => s.selectedAppIds);
  const hydrated = useVoidStore((s) => s.hydrated);

  const matchedApp = isAppMatchingSelected(targetPackageName, selectedAppIds);
  const isInvalidApp = !targetPackageName || antiScrollEnabled === false || (hydrated && selectedAppIds.length > 0 && !matchedApp);

  useEffect(() => {
    if (isInvalidApp) {
      try { router.replace('/(tabs)'); } catch {}
    }
  }, [isInvalidApp]);

  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const isCompactHeight = height < 700;
  const horizontalPad = width < 360 ? 18 : 26;
  const titleFontSize = Math.min(28, Math.max(22, Math.round(width * 0.072)));
  const titleLineHeight = Math.round(titleFontSize * 1.28);
  const topInset = Math.max(insets.top, Platform.OS === 'android' ? 28 : 0);
  const bottomInset = Math.max(insets.bottom, Platform.OS === 'android' ? 12 : 0);

  const heroOpacity = useSharedValue(0);
  const heroTranslateY = useSharedValue(8);
  const actionsOpacity = useSharedValue(0);
  const actionsTranslateY = useSharedValue(8);

  const easeConfig = {
    duration: 280,
    easing: Easing.bezier(0.25, 0.1, 0.25, 1),
  };

  useEffect(() => {
    if (targetPackageName) {
      void resetScrollCount(targetPackageName);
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
  }, [targetPackageName]);

  useEffect(() => {
    if (hapticEnabled) {
      try { Vibration.vibrate(18); } catch {}
    }

    const ease = Easing.bezier(0.25, 0.1, 0.25, 1);
    const pauseMs = Math.max(0, Math.floor(breathingSeconds)) * 1000;
    const textDuration = pauseMs > 0 ? pauseMs : 280;
    const revealConfig = { duration: 280, easing: ease };

    // 1. Text fades in over the pause duration
    heroOpacity.value = withTiming(1, { duration: textDuration, easing: ease });
    heroTranslateY.value = withTiming(0, { duration: Math.min(600, textDuration), easing: ease });

    if (pauseMs <= 0) {
      actionsOpacity.value = withDelay(80, withTiming(1, revealConfig));
      actionsTranslateY.value = withDelay(80, withTiming(0, revealConfig));
      setActionsUnlocked(true);
      return;
    }

    // 2. Interactive action buttons appear after the pause duration elapses
    setActionsUnlocked(false);
    actionsOpacity.value = withDelay(pauseMs, withTiming(1, revealConfig));
    actionsTranslateY.value = withDelay(pauseMs, withTiming(0, revealConfig));

    const timer = setTimeout(() => {
      setActionsUnlocked(true);
    }, pauseMs);

    return () => clearTimeout(timer);
  }, [hapticEnabled, breathingSeconds]);

  const heroAnimStyle = useAnimatedStyle(() => ({
    opacity: heroOpacity.value,
    transform: [{ translateY: heroTranslateY.value }],
  }), []);

  const actionsAnimStyle = useAnimatedStyle(() => ({
    opacity: actionsOpacity.value,
    transform: [{ translateY: actionsTranslateY.value }],
  }), []);

  const handleFinishTask = useCallback(async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    if (hapticEnabled) {
      try { Vibration.vibrate(20); } catch {}
    }
    if (targetPackageName) {
      await resetScrollCount(targetPackageName);
    }
    if (Platform.OS === 'ios') {
      try {
        router.replace('/(tabs)');
      } catch {}
    } else {
      await handleExitToHome(targetPackageName);
    }
  }, [isSubmitting, hapticEnabled, targetPackageName]);

  const handleConfirmTime = useCallback(async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    if (hapticEnabled) {
      try { Vibration.vibrate(25); } catch {}
    }
    if (targetPackageName) {
      try {
        useVoidStore.getState().extendIntentionalSession(targetPackageName, selectedMinutes);
      } catch {}
      if (Platform.OS === 'ios') {
        try {
          await openExternalApp(targetPackageName);
          router.replace('/(tabs)');
        } catch (e) {
          console.error('iOS anti-scroll return failed:', e);
        }
      } else {
        await setAntiScrollTimer(targetPackageName, selectedMinutes);
      }
    }
  }, [isSubmitting, hapticEnabled, targetPackageName, selectedMinutes]);

  const handleContinueFromSlider = useCallback(async () => {
    if (isSubmitting) return;
    if (isMessageSomeone) {
      await handleConfirmTime();
      return;
    }
    await runEnjoyLoopSequence(() => handleConfirmTime());
  }, [isSubmitting, isMessageSomeone, handleConfirmTime, runEnjoyLoopSequence]);

  if (isInvalidApp || !targetPackageName) {
    return null;
  }

  return (
    <View style={styles.container}>
      <View style={styles.root}>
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
          contentFadeStyle,
        ]}
        pointerEvents={isTransitioning ? 'none' : 'auto'}
      >
        <Animated.View style={[styles.heroSection, heroAnimStyle]}>
          <View style={styles.statWrap}>
            <Text
              maxFontSizeMultiplier={1.15}
              style={[styles.statTitle, { fontSize: titleFontSize, lineHeight: titleLineHeight }]}
            >
              You scrolled {actualScrollCount} times in{' '}
              <Text style={styles.appNameHighlight}>{targetAppName}</Text>
            </Text>

            <Text maxFontSizeMultiplier={1.15} style={styles.subheadingText}>
              {getPlayfulReminderQuestion(userIntention)}
            </Text>
          </View>
        </Animated.View>

        <Animated.View
          style={[
            styles.actions,
            actionsAnimStyle,
            { paddingBottom: Math.max(bottomInset, 10) },
          ]}
          pointerEvents={actionsUnlocked ? 'auto' : 'none'}
        >
          <View style={styles.buttonStack}>
            {/* Time Selection Pills */}
            <View style={styles.timePillsWrap}>
              <Text style={styles.timePillsHeader}>Need more time?</Text>
              <View style={styles.timePillsRow}>
                {TIME_OPTIONS.map((mins) => {
                  const isSelected = selectedMinutes === mins;
                  return (
                    <Pressable
                      key={mins}
                      onPress={() => {
                        if (hapticEnabled) { try { Vibration.vibrate(10); } catch {} }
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

            {(() => {
              const finishButton = (
                <TouchableOpacity
                  key="finish-task-button"
                  onPress={handleFinishTask}
                  disabled={isSubmitting}
                  activeOpacity={0.85}
                  style={styles.primaryButton}
                  accessibilityRole="button"
                  accessibilityLabel="Yes, I finished"
                >
                  <VoidIcon name="home" size={16} color={VOID_BLACK} />
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.85}
                    maxFontSizeMultiplier={1.15}
                    style={styles.primaryButtonText}
                  >
                    Yes, I finished
                  </Text>
                </TouchableOpacity>
              );

              const continueSlider = (
                <VoidSlideButton
                  key="anti-scroll-continue-slider"
                  label={`Slide to continue (${selectedMinutes}m)`}
                  disabled={isSubmitting}
                  hapticEnabled={hapticEnabled}
                  completionHoldMs={isMessageSomeone ? 0 : undefined}
                  onConfirm={handleContinueFromSlider}
                />
              );

              return (
                <View style={styles.buttonCol}>
                  {isButtonsReversed ? (
                    <>
                      {continueSlider}
                      {finishButton}
                    </>
                  ) : (
                    <>
                      {finishButton}
                      {continueSlider}
                    </>
                  )}
                </View>
              );
            })()}
          </View>
        </Animated.View>
      </Animated.View>
      <EnjoyTheLoopOverlay animatedStyle={loopTextStyle} />
    </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: VOID_BLACK,
  },
  root: {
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
    gap: 10,
  },
  statTitle: {
    width: '100%',
    color: VOID_SILVER,
    fontFamily: Design.fonts.semibold,
    fontSize: 28,
    lineHeight: 36,
    letterSpacing: -0.8,
    textAlign: 'center',
    includeFontPadding: false,
  },
  appNameHighlight: {
    color: VOID_SILVER,
    fontFamily: Design.fonts.bold,
  },
  subheadingText: {
    width: '100%',
    color: VOID_TEXT_MUTED,
    fontFamily: Design.fonts.regular,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    paddingHorizontal: 12,
    includeFontPadding: false,
  },
  intentionCard: {
    width: '100%',
    maxWidth: 350,
    backgroundColor: 'rgba(236, 240, 247, 0.04)',
    borderRadius: Design.radius.lg,
    borderWidth: 1,
    borderColor: 'rgba(242, 246, 252, 0.055)',
    paddingVertical: 18,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 8,
  },
  intentionHeader: {
    color: VOID_TEXT_SOFT,
    fontFamily: Design.fonts.medium,
    fontSize: 12,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  intentionText: {
    color: VOID_SILVER,
    fontFamily: Design.fonts.semibold,
    fontSize: 17,
    textAlign: 'center',
  },
  actions: {
    width: '100%',
    maxWidth: 398,
    alignSelf: 'center',
    gap: 16,
  },
  buttonStack: {
    gap: 16,
    width: '100%',
  },
  buttonCol: {
    gap: 12,
    width: '100%',
  },
  timePillsWrap: {
    gap: 8,
    width: '100%',
    alignItems: 'center',
    marginBottom: 4,
  },
  timePillsHeader: {
    color: VOID_TEXT_SOFT,
    fontFamily: Design.fonts.medium,
    fontSize: 12,
    letterSpacing: 0.3,
  },
  timePillsRow: {
    flexDirection: 'row',
    width: '100%',
    gap: 8,
    marginBottom: 4,
  },
  timePill: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: Design.radius.pill,
    backgroundColor: 'rgba(236, 240, 247, 0.04)',
    borderWidth: 1,
    borderColor: VOID_RING_SOFT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timePillSelected: {
    backgroundColor: VOID_SILVER,
    borderColor: VOID_SILVER,
  },
  timePillText: {
    color: VOID_TEXT_MUTED,
    fontFamily: Design.fonts.medium,
    fontSize: 12,
  },
  timePillTextSelected: {
    color: VOID_BLACK,
    fontFamily: Design.fonts.bold,
  },
  primaryButton: {
    backgroundColor: '#E6EAF1',
    minHeight: 56,
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: Design.radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    elevation: 4,
  },
  primaryButtonPressed: {
    opacity: 0.94,
    transform: [{ scale: 0.98 }],
  },
  primaryButtonText: {
    color: VOID_BLACK,
    fontFamily: Design.fonts.semibold,
    fontSize: 16,
    letterSpacing: 0.1,
    includeFontPadding: false,
    flexShrink: 1,
  },
  secondaryButton: {
    backgroundColor: 'rgba(236, 240, 247, 0.03)',
    minHeight: 52,
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: Design.radius.pill,
    borderWidth: 1,
    borderColor: VOID_RING_SOFT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  secondaryButtonPressed: {
    opacity: 0.82,
    backgroundColor: 'rgba(240, 244, 252, 0.06)',
  },
  secondaryButtonText: {
    color: VOID_TEXT_MUTED,
    fontFamily: Design.fonts.medium,
    fontSize: 14,
    letterSpacing: 0.2,
  },
});
