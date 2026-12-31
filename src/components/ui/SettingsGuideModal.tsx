import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import Animated, {
  Easing,
  Extrapolation,
  cancelAnimation,
  interpolate,
  runOnJS,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Home,
  Lock,
  MessageCircle,
  Moon,
  SlidersHorizontal,
  Sparkles,
  Target,
  Wind,
  X,
  Zap,
} from 'lucide-react-native';
import { Design } from '../../theme/design';
import { getOpeningReasonRule } from '../../types/void';
import { useVoidStore } from '../../store/useVoidStore';
import { useBottomSheetPortalStore } from '../../store/useBottomSheetPortalStore';
import { AppBackground } from './AppBackground';
import { Toggle } from './Toggle';

export type GuideSettingId =
  | 'pause'
  | 'session'
  | 'limit'
  | 'reasons'
  | 'hoverpill'
  | 'antiscroll'
  | 'focus'
  | 'sleep'
  | 'strict';

interface GuideSettingDef {
  id: GuideSettingId;
  group: 'pauses' | 'automation' | 'protection';
  title: string;
  fullDesc: string;
  whereToFind: string;
  icon: React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
}

const GUIDE_SETTINGS: GuideSettingDef[] = [
  {
    id: 'pause',
    group: 'pauses',
    title: 'Mindful pause duration',
    fullDesc:
      'Every time you open a guarded app, Void fades in the prompt over your pause duration before unlocking the buttons. This interrupts autopilot habits and gives your brain a moment to decide.',
    whereToFind: 'Settings → Pauses & Sessions → Mindful pause duration',
    icon: Wind,
  },
  {
    id: 'session',
    group: 'pauses',
    title: 'Session duration',
    fullDesc:
      'Sets how many minutes a pass lasts before Void steps back in. When your session ends, you can close the app or slide to pick extra minutes intentionally.',
    whereToFind: 'Settings → Pauses & Sessions → Session duration',
    icon: Clock3,
  },
  {
    id: 'limit',
    group: 'pauses',
    title: 'Daily pass limit',
    fullDesc:
      'Caps how many passes you can use each day for a guarded app. Once your daily passes reach zero, the continue slider locks until tomorrow.',
    whereToFind: 'Settings → Pauses & Sessions → Daily pass limit',
    icon: Target,
  },
  {
    id: 'reasons',
    group: 'pauses',
    title: 'Opening details & reasons',
    fullDesc:
      'Shows how many times you opened the app today and asks what you are there to do. Selecting an intention chip unlocks the continue slider.',
    whereToFind: 'Settings → Pauses & Sessions → Opening details & Custom opening reasons',
    icon: MessageCircle,
  },
  {
    id: 'hoverpill',
    group: 'pauses',
    title: 'Hover warning pill',
    fullDesc:
      'For selected opening reasons, Void keeps the app open without blocking it. When time expires, a compact pill floats at the top so you can adjust extra minutes with − / + and tap to extend.',
    whereToFind: 'Settings → Pauses & Sessions → Opening reasons settings',
    icon: SlidersHorizontal,
  },
  {
    id: 'antiscroll',
    group: 'automation',
    title: 'Anti-scroll reminder',
    fullDesc:
      'Counts feed swipes while you are inside an app. Once you hit your scroll threshold, Void checks in and lets you finish or choose a timed stay.',
    whereToFind: 'Settings → Automation → Anti-scroll reminder',
    icon: Zap,
  },
  {
    id: 'focus',
    group: 'automation',
    title: 'Focus schedule',
    fullDesc:
      'Automatically switches scheduled apps into strict mode during your work or study hours so distractions stay out of reach.',
    whereToFind: 'Settings → Automation → Focus schedule',
    icon: Briefcase,
  },
  {
    id: 'sleep',
    group: 'automation',
    title: 'Sleep schedule',
    fullDesc:
      'Enforces strict nighttime boundaries between your bedtime and wake time so late-night scrolling never steals your rest.',
    whereToFind: 'Settings → Automation → Sleep schedule',
    icon: Moon,
  },
  {
    id: 'strict',
    group: 'protection',
    title: 'Strict mode',
    fullDesc:
      'Removes temporary passes and session extensions completely for a specific app. Only closing the app remains available.',
    whereToFind: 'Home → Tap any guarded app → Strict mode',
    icon: Lock,
  },
];

const GUIDE_GROUPS: Array<{ key: GuideSettingDef['group']; title: string }> = [
  { key: 'pauses', title: 'Pauses & Sessions' },
  { key: 'automation', title: 'Automation' },
  { key: 'protection', title: 'Per-app protection' },
];

const ENTER_EASE = Easing.bezier(0.22, 1, 0.36, 1);
const EXIT_EASE = Easing.bezier(0.32, 0, 0.67, 0.9);
const TIME_OPTIONS = [1, 2, 3, 5, 10];
const REASON_CHIPS = ['Message someone', 'Post something', 'Check something', 'Just checking'];

const VIRTUAL_SCREEN_W = 360;
const IPHONE_ASPECT = 19.5 / 9;

function MiniVoidPrimaryButton({ label }: { label: string }) {
  return (
    <View style={simStyles.primaryButton}>
      <Home size={16} color="#080707" strokeWidth={2.2} />
      <Text allowFontScaling={false} style={simStyles.primaryButtonText} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

function MiniVoidSlider({
  label,
  disabled = false,
  slideAnimStyle,
}: {
  label: string;
  disabled?: boolean;
  slideAnimStyle?: any;
}) {
  return (
    <View style={[simStyles.sliderWrapper, disabled && simStyles.sliderWrapperDisabled]}>
      <View style={simStyles.sliderTrack}>
        <View style={simStyles.sliderTextWrap}>
          <Text
            allowFontScaling={false}
            style={[simStyles.sliderLabel, disabled && simStyles.sliderLabelDisabled]}
            numberOfLines={1}
          >
            {label}
          </Text>
        </View>
      </View>
      <Animated.View
        style={[
          simStyles.sliderThumb,
          disabled && simStyles.sliderThumbDisabled,
          slideAnimStyle,
        ]}
      >
        <ArrowRight size={20} color={disabled ? '#7A767A' : '#080707'} strokeWidth={2.4} />
      </Animated.View>
    </View>
  );
}

function PhoneMockupFrame({
  children,
  compact,
  screenWidth,
  screenHeight,
}: {
  children: React.ReactNode;
  compact: boolean;
  screenWidth: number;
  screenHeight: number;
}) {
  // True modern iPhone 9:19.5 proportions with scaled 360px virtual viewport so nothing squishes or wraps
  const maxPhoneH = Math.min(436, Math.max(310, Math.round(screenHeight * (compact ? 0.42 : 0.48))));
  const phoneW = Math.min(Math.round(screenWidth * 0.60), Math.round(maxPhoneH / IPHONE_ASPECT));
  const phoneH = Math.round(phoneW * IPHONE_ASPECT);

  const bezelPad = 4;
  const bezelBorder = 1.5;
  const innerW = Math.max(120, phoneW - (bezelPad + bezelBorder) * 2);
  const innerH = Math.max(240, phoneH - (bezelPad + bezelBorder) * 2);
  const scale = innerW / VIRTUAL_SCREEN_W;
  const virtualH = Math.round(innerH / scale);

  return (
    <View style={[simStyles.phoneChassisWrap, { width: phoneW, height: phoneH }]}>
      <View style={simStyles.sideBtnAction} />
      <View style={simStyles.sideBtnLeftTop} />
      <View style={simStyles.sideBtnLeftBottom} />
      <View style={simStyles.sideBtnRight} />

      <View style={simStyles.phoneBezel}>
        <View style={simStyles.phoneScreenClip}>
          <View
            style={[
              simStyles.virtualScreen,
              {
                width: VIRTUAL_SCREEN_W,
                height: virtualH,
                transform: [{ scale }],
              },
            ]}
          >
            <View style={simStyles.phoneTopBar}>
              <Text allowFontScaling={false} style={simStyles.phoneClock}>
                9:41
              </Text>
              <View style={simStyles.dynamicIsland}>
                <View style={simStyles.islandLens} />
              </View>
              <View style={simStyles.statusRight}>
                <View style={simStyles.signalBars}>
                  <View style={[simStyles.signalBar, { height: 4 }]} />
                  <View style={[simStyles.signalBar, { height: 6 }]} />
                  <View style={[simStyles.signalBar, { height: 8 }]} />
                  <View style={[simStyles.signalBar, { height: 10 }]} />
                </View>
                <View style={simStyles.batteryOutline}>
                  <View style={simStyles.batteryFill} />
                </View>
              </View>
            </View>

            <View style={simStyles.phoneBody}>{children}</View>

            <View style={simStyles.homeIndicatorWrap}>
              <View style={simStyles.homeIndicator} />
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

function SettingLiveSimulation({
  settingId,
  compact,
  screenWidth,
  screenHeight,
}: {
  settingId: GuideSettingId;
  compact: boolean;
  screenWidth: number;
  screenHeight: number;
}) {
  const progress = useSharedValue(0);
  const [phaseStep, setPhaseStep] = useState(0);

  useEffect(() => {
    cancelAnimation(progress);
    setPhaseStep(0);
    progress.value = 0;
    progress.value = withRepeat(
      withTiming(1, { duration: 5400, easing: Easing.linear }),
      -1,
      false
    );

    return () => {
      cancelAnimation(progress);
    };
  }, [settingId, progress]);

  useAnimatedReaction(
    () => Math.floor(progress.value * 54),
    (nextStep, prevStep) => {
      if (nextStep !== prevStep) {
        runOnJS(setPhaseStep)(nextStep);
      }
    },
    [settingId]
  );

  const phase = phaseStep / 54;

  // Real VoidScreen pause animation: text fades in & rises over breathingSeconds, then buttons appear
  const pauseHeroStyle = useAnimatedStyle(() => {
    const opacity = interpolate(progress.value, [0, 0.52, 0.92, 1], [0.05, 1, 1, 0.05], Extrapolation.CLAMP);
    const translateY = interpolate(progress.value, [0, 0.45], [6, 0], Extrapolation.CLAMP);
    return { opacity, transform: [{ translateY }] };
  });

  const pauseActionsStyle = useAnimatedStyle(() => {
    const opacity = interpolate(progress.value, [0.54, 0.62, 0.92, 1], [0, 1, 1, 0], Extrapolation.CLAMP);
    const translateY = interpolate(progress.value, [0.54, 0.62], [6, 0], Extrapolation.CLAMP);
    return { opacity, transform: [{ translateY }] };
  });

  // Session expired slider thumb slide before transitioning to duration picker
  const sessionSlideStyle = useAnimatedStyle(() => {
    const tx = interpolate(progress.value, [0.24, 0.41], [0, 260], Extrapolation.CLAMP);
    return { transform: [{ translateX: tx }] };
  });

  // Hover warning pill floating over open app (matches VoidAccessibilityService overlay)
  const hoverPillAnimStyle = useAnimatedStyle(() => {
    const opacity = interpolate(
      progress.value,
      [0.14, 0.22, 0.78, 0.86],
      [0, 1, 1, 0],
      Extrapolation.CLAMP
    );
    const translateY = interpolate(
      progress.value,
      [0.14, 0.22, 0.78, 0.86],
      [-28, 0, 0, -28],
      Extrapolation.CLAMP
    );
    const scale = interpolate(
      progress.value,
      [0.14, 0.22, 0.72, 0.76, 0.86],
      [0.94, 1, 1, 0.96, 0.94],
      Extrapolation.CLAMP
    );
    return { opacity, transform: [{ translateY }, { scale }] };
  });

  const hoverPlusBtnStyle = useAnimatedStyle(() => {
    const s = interpolate(
      progress.value,
      [0.44, 0.48, 0.52],
      [1, 0.84, 1],
      Extrapolation.CLAMP
    );
    return { transform: [{ scale: s }] };
  });

  const hoverAddBtnStyle = useAnimatedStyle(() => {
    const s = interpolate(
      progress.value,
      [0.68, 0.72, 0.76],
      [1, 0.92, 1],
      Extrapolation.CLAMP
    );
    return { transform: [{ scale: s }] };
  });

  const hoverExtendedToastStyle = useAnimatedStyle(() => {
    const opacity = interpolate(
      progress.value,
      [0.77, 0.82, 0.94, 0.99],
      [0, 1, 1, 0],
      Extrapolation.CLAMP
    );
    return { opacity };
  });

  // Anti-scroll: feed scrolling up -> full-screen Void anti-scroll screen fades in
  const feedScrollStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateY: -interpolate(
          progress.value,
          [0, 0.08, 0.16, 0.24, 0.32, 0.42, 0.96, 1],
          [0, 72, 148, 224, 300, 380, 380, 0],
          Extrapolation.CLAMP
        ),
      },
    ],
  }));

  const hoverFeedScrollStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateY: -interpolate(
          progress.value,
          [0, 0.5, 1],
          [0, 260, 0],
          Extrapolation.CLAMP
        ),
      },
    ],
  }));

  const swipeFingerStyle = useAnimatedStyle(() => {
    const cycle = (progress.value % 0.10) / 0.10;
    const active = progress.value >= 0.02 && progress.value <= 0.41;
    const opacity = active
      ? interpolate(cycle, [0, 0.15, 0.75, 1], [0, 0.85, 0.85, 0], Extrapolation.CLAMP)
      : 0;
    const translateY = interpolate(cycle, [0, 1], [34, -42], Extrapolation.CLAMP);
    return { opacity, transform: [{ translateY }] };
  });

  const antiScrollScreenStyle = useAnimatedStyle(() => {
    const opacity = interpolate(progress.value, [0.43, 0.50, 0.92, 0.99], [0, 1, 1, 0], Extrapolation.CLAMP);
    const translateY = interpolate(progress.value, [0.43, 0.50], [8, 0], Extrapolation.CLAMP);
    return { opacity, transform: [{ translateY }] };
  });

  if (settingId === 'pause') {
    return (
      <PhoneMockupFrame compact={compact} screenWidth={screenWidth} screenHeight={screenHeight}>
        <View style={simStyles.voidScreenContainer}>
          <View style={simStyles.voidHeroSection}>
            <Animated.View style={[simStyles.voidStatWrap, pauseHeroStyle]}>
              <Text style={simStyles.voidStatText}>
                You're opening <Text style={simStyles.voidAppHighlight}>Instagram</Text>
              </Text>
            </Animated.View>
          </View>

          <Animated.View style={[simStyles.voidActionsBottom, pauseActionsStyle]}>
            <MiniVoidPrimaryButton label="Close the app" />
            <MiniVoidSlider label="Slide to continue (3m)" />
          </Animated.View>
        </View>
      </PhoneMockupFrame>
    );
  }

  if (settingId === 'session') {
    const step2 = phase >= 0.45;
    return (
      <PhoneMockupFrame compact={compact} screenWidth={screenWidth} screenHeight={screenHeight}>
        <View style={simStyles.voidScreenContainer}>
          {!step2 ? (
            <>
              <View style={simStyles.voidHeroSection}>
                <View style={simStyles.voidStatWrap}>
                  <Text style={simStyles.voidStatText}>
                    Your session ended for <Text style={simStyles.voidAppHighlight}>Instagram</Text>
                  </Text>
                  <Text style={simStyles.voidSubheading}>
                    Time flies when you're scrolling.
                  </Text>
                </View>
              </View>

              <View style={simStyles.voidActionsBottom}>
                <MiniVoidPrimaryButton label="Close the app" />
                <MiniVoidSlider
                  label="Slide to extend 2 minutes"
                  slideAnimStyle={sessionSlideStyle}
                />
              </View>
            </>
          ) : (
            <>
              <View style={simStyles.voidHeroSection}>
                <View style={simStyles.voidStatWrap}>
                  <Text style={simStyles.voidStatText}>
                    How many minutes do you want?
                  </Text>
                  <Text style={simStyles.voidSubheading}>
                    Choose how long to stay in{' '}
                    <Text style={simStyles.voidAppHighlight}>Instagram</Text>
                  </Text>
                </View>
              </View>

              <View style={simStyles.voidActionsBottom}>
                <View style={simStyles.timePillsRow}>
                  {TIME_OPTIONS.map((m) => {
                    const selected = m === 3;
                    return (
                      <View
                        key={m}
                        style={[simStyles.timePill, selected && simStyles.timePillSelected]}
                      >
                        <Text
                          style={[
                            simStyles.timePillText,
                            selected && simStyles.timePillTextSelected,
                          ]}
                        >
                          {m}m
                        </Text>
                      </View>
                    );
                  })}
                </View>
                <MiniVoidPrimaryButton label="Close the app" />
                <MiniVoidSlider label="Slide to continue (3m)" />
              </View>
            </>
          )}
        </View>
      </PhoneMockupFrame>
    );
  }

  if (settingId === 'limit') {
    return (
      <PhoneMockupFrame compact={compact} screenWidth={screenWidth} screenHeight={screenHeight}>
        <View style={simStyles.voidScreenContainer}>
          <View style={simStyles.voidHeroSection}>
            <View style={simStyles.voidStatWrap}>
              <Text style={simStyles.voidStatText}>
                You're opening <Text style={simStyles.voidAppHighlight}>Instagram</Text>
              </Text>
              <Text style={simStyles.voidSubheading}>3rd opening today</Text>
            </View>
          </View>

          <View style={simStyles.voidActionsBottom}>
            <MiniVoidPrimaryButton label="Close the app" />
            <MiniVoidSlider label="No sessions left for Instagram" disabled />
          </View>
        </View>
      </PhoneMockupFrame>
    );
  }

  if (settingId === 'reasons') {
    const selectedIdx = phase < 0.30 ? -1 : phase < 0.65 ? 0 : 1;
    const isMessage = selectedIdx === 0;
    const sliderLabel =
      selectedIdx === -1
        ? 'Select intention to continue'
        : isMessage
          ? 'Slide to message (1m)'
          : 'Slide to continue (3m)';

    return (
      <PhoneMockupFrame compact={compact} screenWidth={screenWidth} screenHeight={screenHeight}>
        <View style={simStyles.voidScreenContainer}>
          <View style={simStyles.voidHeroSection}>
            <View style={simStyles.voidStatWrap}>
              <Text style={simStyles.voidStatText}>
                You're opening <Text style={simStyles.voidAppHighlight}>Instagram</Text>
              </Text>
              <Text style={simStyles.voidSubheading}>3rd opening today</Text>
            </View>
          </View>

          <View style={simStyles.voidActionsBottom}>
            <View style={simStyles.reasonContainer}>
              <Text style={simStyles.reasonPromptTitle}>What are you here to do?</Text>
              <View style={simStyles.reasonChipsWrap}>
                {REASON_CHIPS.map((chip, idx) => {
                  const active = idx === selectedIdx;
                  return (
                    <View
                      key={chip}
                      style={[simStyles.reasonChip, active && simStyles.reasonChipSelected]}
                    >
                      <Text
                        style={[
                          simStyles.reasonChipText,
                          active && simStyles.reasonChipTextSelected,
                        ]}
                        numberOfLines={1}
                      >
                        {chip}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>

            <MiniVoidPrimaryButton label="Close the app" />
            <MiniVoidSlider label={sliderLabel} disabled={selectedIdx === -1} />
          </View>
        </View>
      </PhoneMockupFrame>
    );
  }

  if (settingId === 'hoverpill') {
    const addedMins = phase >= 0.48 ? 10 : 5;
    return (
      <PhoneMockupFrame compact={compact} screenWidth={screenWidth} screenHeight={screenHeight}>
        <View style={simStyles.voidScreenContainer}>
          {/* Open app stays active underneath (non-blocking) */}
          <View style={simStyles.feedViewport}>
            <Animated.View style={[simStyles.feedTrack, hoverFeedScrollStyle]}>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <View key={n} style={simStyles.feedCard}>
                  <View style={simStyles.feedCardHeader}>
                    <View style={simStyles.feedAvatar} />
                    <View style={simStyles.feedLineShort} />
                  </View>
                  <View style={simStyles.feedMediaBox} />
                </View>
              ))}
            </Animated.View>
          </View>

          {/* Compact floating hover warning pill from VoidAccessibilityService */}
          <Animated.View style={[simStyles.hoverPillOverlayWrap, hoverPillAnimStyle]}>
            <View style={simStyles.hoverPill}>
              <View style={simStyles.hoverPillDot} />
              <Text allowFontScaling={false} style={simStyles.hoverPillLabel}>
                Time expired
              </Text>
              <View style={simStyles.hoverStepBtn}>
                <Text allowFontScaling={false} style={simStyles.hoverStepBtnTextDim}>
                  −
                </Text>
              </View>
              <Animated.View style={[simStyles.hoverAddBtn, hoverAddBtnStyle]}>
                <Text allowFontScaling={false} style={simStyles.hoverAddBtnText}>
                  +{addedMins}m
                </Text>
              </Animated.View>
              <Animated.View style={[simStyles.hoverStepBtn, hoverPlusBtnStyle]}>
                <Text allowFontScaling={false} style={simStyles.hoverStepBtnText}>
                  +
                </Text>
              </Animated.View>
            </View>
          </Animated.View>

          <Animated.View style={[simStyles.hoverExtendedPill, hoverExtendedToastStyle]}>
            <Text allowFontScaling={false} style={simStyles.hoverExtendedText}>
              Extended +{addedMins}m · App stayed open
            </Text>
          </Animated.View>
        </View>
      </PhoneMockupFrame>
    );
  }

  if (settingId === 'antiscroll') {
    const swipes = Math.min(10, Math.max(1, Math.round((phase / 0.42) * 10)));
    return (
      <PhoneMockupFrame compact={compact} screenWidth={screenWidth} screenHeight={screenHeight}>
        <View style={simStyles.voidScreenContainer}>
          {/* Simulated feed scrolling before threshold */}
          <View style={simStyles.feedViewport}>
            <Animated.View style={[simStyles.feedTrack, feedScrollStyle]}>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <View key={n} style={simStyles.feedCard}>
                  <View style={simStyles.feedCardHeader}>
                    <View style={simStyles.feedAvatar} />
                    <View style={simStyles.feedLineShort} />
                  </View>
                  <View style={simStyles.feedMediaBox} />
                </View>
              ))}
            </Animated.View>
            <Animated.View style={[simStyles.swipeTouchDot, swipeFingerStyle]} />
            <View style={simStyles.swipePill}>
              <Text style={simStyles.swipePillText}>{swipes} / 10 scrolls</Text>
            </View>
          </View>

          {/* Real anti-scroll.tsx full-screen Void overlay */}
          <Animated.View style={[simStyles.antiScrollOverlay, antiScrollScreenStyle]}>
            <View style={simStyles.voidHeroSection}>
              <View style={simStyles.voidStatWrap}>
                <Text style={simStyles.voidStatText}>
                  You scrolled 10 times in{' '}
                  <Text style={simStyles.voidAppHighlight}>Instagram</Text>
                </Text>
                <Text style={simStyles.voidSubheading}>
                  Did you finish what you came for?
                </Text>
              </View>
            </View>

            <View style={simStyles.voidActionsBottom}>
              <Text style={simStyles.timePillsHeader}>Need more time?</Text>
              <View style={simStyles.timePillsRow}>
                {TIME_OPTIONS.map((m) => {
                  const selected = m === 3;
                  return (
                    <View
                      key={m}
                      style={[simStyles.timePill, selected && simStyles.timePillSelected]}
                    >
                      <Text
                        style={[
                          simStyles.timePillText,
                          selected && simStyles.timePillTextSelected,
                        ]}
                      >
                        {m}m
                      </Text>
                    </View>
                  );
                })}
              </View>
              <MiniVoidPrimaryButton label="Yes, I finished" />
              <MiniVoidSlider label="Slide to continue (3m)" />
            </View>
          </Animated.View>
        </View>
      </PhoneMockupFrame>
    );
  }

  if (settingId === 'focus' || settingId === 'sleep') {
    const isFocus = settingId === 'focus';
    const Icon = isFocus ? Briefcase : Moon;
    const badgeLabel = isFocus ? 'Focus · 09:00 – 17:00' : 'Sleep · 22:00 – 07:00';
    return (
      <PhoneMockupFrame compact={compact} screenWidth={screenWidth} screenHeight={screenHeight}>
        <View style={simStyles.voidScreenContainer}>
          <View style={simStyles.schedulePillWrap}>
            <View style={simStyles.schedulePill}>
              <Icon size={14} color="#FCFBFD" strokeWidth={2} />
              <Text allowFontScaling={false} style={simStyles.schedulePillText}>
                {badgeLabel}
              </Text>
            </View>
          </View>

          <View style={simStyles.voidHeroSection}>
            <View style={simStyles.voidStatWrap}>
              <Text style={simStyles.voidStatText}>
                You're opening <Text style={simStyles.voidAppHighlight}>Instagram</Text>
              </Text>
            </View>
          </View>

          <View style={simStyles.voidActionsBottom}>
            <MiniVoidPrimaryButton label="Close the app" />
            <View style={simStyles.strictModeNotice}>
              <Lock size={14} color="#A6A1A1" strokeWidth={2} />
              <Text allowFontScaling={false} style={simStyles.strictModeText}>
                Strict mode: passes disabled
              </Text>
            </View>
          </View>
        </View>
      </PhoneMockupFrame>
    );
  }

  // strict mode — matches VoidScreen.tsx with strictMode={true} (no slider at all)
  return (
    <PhoneMockupFrame compact={compact} screenWidth={screenWidth} screenHeight={screenHeight}>
      <View style={simStyles.voidScreenContainer}>
        <View style={simStyles.voidHeroSection}>
          <View style={simStyles.voidStatWrap}>
            <Text style={simStyles.voidStatText}>
              You're opening <Text style={simStyles.voidAppHighlight}>Instagram</Text>
            </Text>
          </View>
        </View>

        <View style={simStyles.voidActionsBottom}>
          <MiniVoidPrimaryButton label="Close the app" />
          <View style={simStyles.strictModeNotice}>
            <Lock size={14} color="#A6A1A1" strokeWidth={2} />
            <Text allowFontScaling={false} style={simStyles.strictModeText}>
              Strict mode: passes disabled
            </Text>
          </View>
        </View>
      </View>
    </PhoneMockupFrame>
  );
}

interface SettingsGuideModalProps {
  visible: boolean;
  onClose: () => void;
}

function SettingsGuideContent({ visible, onClose }: SettingsGuideModalProps) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const isCompactHeight = height < 700;
  const [selectedId, setSelectedId] = useState<GuideSettingId | null>(null);

  const settings = useVoidStore((s) => s.settings);
  const focusSchedule = useVoidStore((s) => s.focusSchedule);
  const updateSettings = useVoidStore((s) => s.updateSettings);
  const updateFocusSchedule = useVoidStore((s) => s.updateFocusSchedule);

  const containerOpacity = useSharedValue(0);
  const containerTranslateY = useSharedValue(14);
  const isClosingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const finishDismiss = useCallback(() => {
    isClosingRef.current = false;
    setSelectedId(null);
    onCloseRef.current();
  }, []);

  const dismiss = useCallback(() => {
    if (isClosingRef.current) return;
    isClosingRef.current = true;
    cancelAnimation(containerOpacity);
    cancelAnimation(containerTranslateY);
    containerTranslateY.value = withTiming(14, { duration: 220, easing: EXIT_EASE });
    containerOpacity.value = withTiming(
      0,
      { duration: 220, easing: EXIT_EASE },
      (finished) => {
        if (finished) runOnJS(finishDismiss)();
      }
    );
  }, [containerOpacity, containerTranslateY, finishDismiss]);

  const dismissRef = useRef(dismiss);
  dismissRef.current = dismiss;

  useEffect(() => {
    if (!visible) return;
    isClosingRef.current = false;
    cancelAnimation(containerOpacity);
    cancelAnimation(containerTranslateY);
    containerOpacity.value = 0;
    containerTranslateY.value = 14;
    containerOpacity.value = withTiming(1, { duration: 280, easing: ENTER_EASE });
    containerTranslateY.value = withTiming(0, { duration: 280, easing: ENTER_EASE });
  }, [visible, containerOpacity, containerTranslateY]);

  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (selectedId !== null) {
        setSelectedId(null);
      } else {
        dismissRef.current();
      }
      return true;
    });
    return () => sub.remove();
  }, [visible, selectedId]);

  const getStatusValue = useCallback(
    (id: GuideSettingId): string => {
      switch (id) {
        case 'pause':
          return `${settings.breathingSeconds}s`;
        case 'session':
          return settings.sessionDurationEnabled ? `${settings.passDurationMinutes}m` : 'Off';
        case 'limit':
          return settings.dailyPassLimitEnabled ? `${settings.dailyPassLimit}/day` : 'Off';
        case 'reasons':
          return settings.showAlternatives ? 'On' : 'Off';
        case 'hoverpill': {
          const list = settings.customOpeningReasons || [
            'Message someone',
            'Post something',
            'Check something specific',
            'Just checking',
          ];
          const count = list.filter(
            (r) => getOpeningReasonRule(r, settings.openingReasonRules).mode === 'non_blocking'
          ).length;
          return count > 0 ? `${count} hover` : 'Standard';
        }
        case 'antiscroll':
          return settings.antiScrollEnabled ? `${settings.antiScrollMaxCount} scrolls` : 'Off';
        case 'focus':
          return focusSchedule.enabled ? 'On' : 'Off';
        case 'sleep':
          return focusSchedule.sleepEnabled ? 'On' : 'Off';
        case 'strict':
          return 'Per-app';
      }
    },
    [settings, focusSchedule]
  );

  const selectedDef = useMemo(
    () => GUIDE_SETTINGS.find((s) => s.id === selectedId) ?? null,
    [selectedId]
  );

  const selectedIdx = selectedDef
    ? GUIDE_SETTINGS.findIndex((s) => s.id === selectedDef.id)
    : -1;

  const rootAnimStyle = useAnimatedStyle(() => ({
    opacity: containerOpacity.value,
    transform: [{ translateY: containerTranslateY.value }],
  }));

  if (!visible) return null;

  const renderToggleForSetting = (id: GuideSettingId) => {
    let label = '';
    let value = false;
    let onChange: ((v: boolean) => void) | null = null;
    let Icon = Sparkles;

    if (id === 'session') {
      label = 'Session duration';
      value = settings.sessionDurationEnabled === true;
      onChange = (v) => updateSettings({ sessionDurationEnabled: v });
      Icon = Clock3;
    } else if (id === 'limit') {
      label = 'Daily pass limit';
      value = settings.dailyPassLimitEnabled === true;
      onChange = (v) => updateSettings({ dailyPassLimitEnabled: v });
      Icon = Target;
    } else if (id === 'reasons') {
      label = 'Opening details';
      value = !!settings.showAlternatives;
      onChange = (v) => updateSettings({ showAlternatives: v });
      Icon = MessageCircle;
    } else if (id === 'antiscroll') {
      label = 'Anti-scroll reminder';
      value = !!settings.antiScrollEnabled;
      onChange = (v) => updateSettings({ antiScrollEnabled: v });
      Icon = Zap;
    } else if (id === 'focus') {
      label = 'Focus schedule';
      value = !!focusSchedule.enabled;
      onChange = (v) => updateFocusSchedule({ enabled: v });
      Icon = Briefcase;
    } else if (id === 'sleep') {
      label = 'Sleep schedule';
      value = !!focusSchedule.sleepEnabled;
      onChange = (v) => updateFocusSchedule({ sleepEnabled: v });
      Icon = Moon;
    }

    if (!onChange) return null;

    return (
      <View style={styles.card}>
        <View style={styles.itemRow}>
          <View style={styles.iconWrap}>
            <Icon size={18} color="#A6A1A1" strokeWidth={1.8} />
          </View>
          <Text style={styles.itemLabel} numberOfLines={1}>
            {label}
          </Text>
          <View style={styles.rightContainer}>
            <Toggle value={value} onValueChange={onChange} />
          </View>
        </View>
      </View>
    );
  };

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.fullScreenOverlay, rootAnimStyle]}>
      <AppBackground />

      <View
        style={[
          styles.safeContainer,
          {
            paddingTop: Math.max(insets.top, 20) + 8,
            paddingBottom: Math.max(insets.bottom, 20) + 8,
          },
        ]}
      >
        {!selectedDef ? (
          <>
            {/* Navigation Bar matching app/(tabs)/settings.tsx */}
            <View style={styles.navBar}>
              <Text style={styles.headerTitle}>How Void works</Text>
              <Pressable
                style={styles.navCircleBtn}
                onPress={dismiss}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Close guide"
              >
                <X size={18} color="#D0D4DC" strokeWidth={2} />
              </Pressable>
            </View>

            <ScrollView
              style={styles.listScroll}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.helperIntroBox}>
                <Text style={styles.helperText}>
                  Only the core detox pause is on by default. Tap any setting to preview how it works on your screen.
                </Text>
              </View>

              {GUIDE_GROUPS.map((group) => {
                const items = GUIDE_SETTINGS.filter((s) => s.group === group.key);
                return (
                  <View key={group.key} style={styles.groupContainer}>
                    <Text style={styles.groupHeader}>{group.title}</Text>
                    <View style={styles.card}>
                      {items.map((item, idx) => {
                        const Icon = item.icon;
                        const isLast = idx === items.length - 1;
                        return (
                          <View key={item.id}>
                            <TouchableOpacity
                              activeOpacity={0.75}
                              style={styles.pressableItem}
                              onPress={() => setSelectedId(item.id)}
                              accessibilityRole="button"
                              accessibilityLabel={item.title}
                            >
                              <View style={styles.itemRow}>
                                <View style={styles.iconWrap}>
                                  <Icon size={18} color="#A6A1A1" strokeWidth={1.8} />
                                </View>
                                <Text style={styles.itemLabel} numberOfLines={1}>
                                  {item.title}
                                </Text>
                                <View style={styles.rightContainer}>
                                  <Text style={styles.valueText} numberOfLines={1}>
                                    {getStatusValue(item.id)}
                                  </Text>
                                  <ChevronRight size={17} color="#A6A1A1" strokeWidth={2} />
                                </View>
                              </View>
                            </TouchableOpacity>
                            {!isLast && <View style={styles.rowDivider} />}
                          </View>
                        );
                      })}
                    </View>
                  </View>
                );
              })}
            </ScrollView>
          </>
        ) : (
          <>
            <View style={styles.navBar}>
              <Pressable
                style={styles.navCircleBtn}
                onPress={() => setSelectedId(null)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Back to guide"
              >
                <ChevronLeft size={20} color="#D0D4DC" strokeWidth={2.2} />
              </Pressable>

              <Text style={styles.navBarTitle} numberOfLines={1}>
                {selectedDef.title}
              </Text>

              <Pressable
                style={styles.navCircleBtn}
                onPress={dismiss}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Close guide"
              >
                <X size={18} color="#D0D4DC" strokeWidth={2} />
              </Pressable>
            </View>

            <ScrollView
              style={styles.detailScroll}
              contentContainerStyle={styles.detailScrollContent}
              showsVerticalScrollIndicator={false}
            >
              <View style={[styles.centerStage, isCompactHeight && { paddingVertical: 4 }]}>
                <SettingLiveSimulation
                  settingId={selectedDef.id}
                  compact={isCompactHeight}
                  screenWidth={width}
                  screenHeight={height}
                />
              </View>

              <View style={styles.detailInfoOpen}>
                <Text style={styles.detailDesc}>{selectedDef.fullDesc}</Text>
                <Text style={styles.detailWhere}>{selectedDef.whereToFind}</Text>
                {renderToggleForSetting(selectedDef.id)}
              </View>
            </ScrollView>

            <View style={styles.detailFooter}>
              <TouchableOpacity
                style={[styles.stepBtn, selectedIdx <= 0 && styles.stepBtnDisabled]}
                disabled={selectedIdx <= 0}
                onPress={() => setSelectedId(GUIDE_SETTINGS[selectedIdx - 1].id)}
                activeOpacity={0.75}
              >
                <ArrowLeft size={15} color="#FCFBFD" strokeWidth={2} />
                <Text style={styles.stepBtnText}>Previous</Text>
              </TouchableOpacity>

              <Text style={styles.stepCounter}>
                {selectedIdx + 1} / {GUIDE_SETTINGS.length}
              </Text>

              {selectedIdx < GUIDE_SETTINGS.length - 1 ? (
                <TouchableOpacity
                  style={styles.stepBtnPrimary}
                  onPress={() => setSelectedId(GUIDE_SETTINGS[selectedIdx + 1].id)}
                  activeOpacity={0.85}
                >
                  <Text style={styles.stepBtnPrimaryText}>Next</Text>
                  <ArrowRight size={15} color="#080707" strokeWidth={2.2} />
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={styles.stepBtnPrimary}
                  onPress={dismiss}
                  activeOpacity={0.85}
                >
                  <Text style={styles.stepBtnPrimaryText}>Done</Text>
                </TouchableOpacity>
              )}
            </View>
          </>
        )}
      </View>
    </Animated.View>
  );
}

export const SettingsGuideModal: React.FC<SettingsGuideModalProps> = (props) => {
  const portalId = useId();
  const mount = useBottomSheetPortalStore((s) => s.mount);
  const unmount = useBottomSheetPortalStore((s) => s.unmount);

  useEffect(() => {
    if (props.visible) {
      mount(portalId, <SettingsGuideContent {...props} />);
    } else {
      unmount(portalId);
    }
  });

  useEffect(() => {
    return () => unmount(portalId);
  }, [portalId, unmount]);

  return null;
};

const styles = StyleSheet.create({
  fullScreenOverlay: {
    zIndex: 1200,
    elevation: 30,
    backgroundColor: '#080707',
  },
  safeContainer: {
    flex: 1,
    paddingHorizontal: Design.spacing.lg,
    justifyContent: 'space-between',
  },

  /* Navigation Bar matching app/(tabs)/settings.tsx */
  navBar: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    paddingHorizontal: 4,
    gap: 12,
  },
  headerTitle: {
    fontSize: 24,
    fontFamily: Design.fonts.semibold,
    color: '#FCFBFD',
    letterSpacing: -0.5,
  },
  navBarTitle: {
    flex: 1,
    fontSize: 17,
    fontFamily: Design.fonts.semibold,
    color: '#FCFBFD',
    letterSpacing: -0.2,
    textAlign: 'center',
  },
  navCircleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#1E1E1E',
    borderWidth: 1,
    borderColor: 'rgba(242, 244, 248, 0.055)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* List view matching SettingsGroup & SettingsItem */
  listScroll: {
    flex: 1,
  },
  listContent: {
    paddingBottom: 24,
  },
  helperIntroBox: {
    paddingHorizontal: 4,
    marginBottom: 20,
  },
  helperText: {
    fontSize: 13,
    fontFamily: Design.fonts.regular,
    color: '#A6A1A1',
    lineHeight: 19,
  },
  groupContainer: {
    marginBottom: 20,
  },
  groupHeader: {
    fontSize: 12,
    fontFamily: Design.fonts.medium,
    color: '#A6A1A1',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  card: {
    backgroundColor: '#161616',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(242, 244, 248, 0.045)',
    overflow: 'hidden',
  },
  pressableItem: {
    width: '100%',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    minHeight: 52,
  },
  iconWrap: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  itemLabel: {
    flex: 1,
    fontSize: 15,
    fontFamily: Design.fonts.medium,
    color: '#FCFBFD',
    letterSpacing: -0.15,
  },
  rightContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    justifyContent: 'flex-end',
  },
  valueText: {
    fontSize: 14,
    fontFamily: Design.fonts.regular,
    color: '#A6A1A1',
    letterSpacing: -0.1,
  },
  rowDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(242, 244, 248, 0.06)',
    marginLeft: 56,
  },

  /* Detail view */
  detailScroll: {
    flex: 1,
  },
  detailScrollContent: {
    flexGrow: 1,
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  centerStage: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 10,
  },
  detailInfoOpen: {
    gap: 10,
    paddingHorizontal: 4,
    marginTop: 8,
    marginBottom: 14,
  },
  detailDesc: {
    fontFamily: Design.fonts.regular,
    fontSize: 14,
    color: '#FCFBFD',
    lineHeight: 20,
  },
  detailWhere: {
    fontFamily: Design.fonts.regular,
    fontSize: 12,
    color: '#A6A1A1',
    marginBottom: 4,
  },
  detailFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 4,
  },
  stepBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: '#1E1E1E',
    borderWidth: 1,
    borderColor: 'rgba(242, 244, 248, 0.055)',
  },
  stepBtnDisabled: {
    opacity: 0.35,
  },
  stepBtnText: {
    fontFamily: Design.fonts.medium,
    fontSize: 13.5,
    color: '#FCFBFD',
  },
  stepCounter: {
    fontFamily: Design.fonts.medium,
    fontSize: 12.5,
    color: '#A6A1A1',
    fontVariant: ['tabular-nums'],
  },
  stepBtnPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 11,
    paddingHorizontal: 18,
    borderRadius: 999,
    backgroundColor: '#FCFBFD',
  },
  stepBtnPrimaryText: {
    fontFamily: Design.fonts.semibold,
    fontSize: 13.5,
    color: '#080707',
  },
});

const simStyles = StyleSheet.create({
  phoneChassisWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sideBtnAction: {
    position: 'absolute',
    left: -2,
    top: 64,
    width: 3,
    height: 16,
    borderTopLeftRadius: 2,
    borderBottomLeftRadius: 2,
    backgroundColor: 'rgba(242, 244, 248, 0.16)',
  },
  sideBtnLeftTop: {
    position: 'absolute',
    left: -2,
    top: 90,
    width: 3,
    height: 28,
    borderTopLeftRadius: 2,
    borderBottomLeftRadius: 2,
    backgroundColor: 'rgba(242, 244, 248, 0.16)',
  },
  sideBtnLeftBottom: {
    position: 'absolute',
    left: -2,
    top: 126,
    width: 3,
    height: 28,
    borderTopLeftRadius: 2,
    borderBottomLeftRadius: 2,
    backgroundColor: 'rgba(242, 244, 248, 0.16)',
  },
  sideBtnRight: {
    position: 'absolute',
    right: -2,
    top: 106,
    width: 3,
    height: 44,
    borderTopRightRadius: 2,
    borderBottomRightRadius: 2,
    backgroundColor: 'rgba(242, 244, 248, 0.16)',
  },
  phoneBezel: {
    flex: 1,
    width: '100%',
    borderRadius: 34,
    padding: 4,
    backgroundColor: '#16161A',
    borderWidth: 1.5,
    borderColor: 'rgba(242, 244, 248, 0.16)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.55,
    shadowRadius: 24,
    elevation: 16,
  },
  phoneScreenClip: {
    flex: 1,
    width: '100%',
    borderRadius: 29,
    backgroundColor: '#080707',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  virtualScreen: {
    backgroundColor: '#080707',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingTop: 14,
    paddingBottom: 10,
  },
  phoneTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 32,
    marginBottom: 8,
  },
  phoneClock: {
    fontFamily: Design.fonts.semibold,
    fontSize: 15,
    color: 'rgba(252, 251, 253, 0.92)',
    fontVariant: ['tabular-nums'],
    width: 58,
    paddingLeft: 4,
  },
  dynamicIsland: {
    width: 106,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#000000',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'flex-end',
    justifyContent: 'center',
    paddingRight: 9,
  },
  islandLens: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: '#11141C',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  statusRight: {
    width: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
    paddingRight: 4,
  },
  signalBars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 2,
  },
  signalBar: {
    width: 3,
    borderRadius: 1.5,
    backgroundColor: 'rgba(252, 251, 253, 0.88)',
  },
  batteryOutline: {
    width: 21,
    height: 11,
    borderRadius: 3,
    borderWidth: 1.2,
    borderColor: 'rgba(252, 251, 253, 0.55)',
    padding: 1.5,
    justifyContent: 'center',
  },
  batteryFill: {
    width: '78%',
    height: '100%',
    borderRadius: 1.2,
    backgroundColor: 'rgba(252, 251, 253, 0.9)',
  },
  phoneBody: {
    flex: 1,
    width: '100%',
  },
  homeIndicatorWrap: {
    alignItems: 'center',
    paddingTop: 10,
  },
  homeIndicator: {
    width: 120,
    height: 4.5,
    borderRadius: 2.25,
    backgroundColor: 'rgba(252, 251, 253, 0.3)',
  },

  /* Real-life VoidScreen replica styles (at 360px virtual iPhone width) */
  voidScreenContainer: {
    flex: 1,
    width: '100%',
    justifyContent: 'space-between',
    paddingTop: 16,
    paddingBottom: 14,
    position: 'relative',
  },
  voidHeroSection: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 10,
  },
  voidStatWrap: {
    width: '100%',
    alignItems: 'center',
    gap: 14,
  },
  voidStatText: {
    color: '#FCFBFD',
    fontFamily: Design.fonts.semibold,
    fontSize: 30,
    lineHeight: 38,
    letterSpacing: -0.75,
    textAlign: 'center',
  },
  voidAppHighlight: {
    color: '#FCFBFD',
    fontFamily: Design.fonts.bold,
  },
  voidSubheading: {
    color: '#A6A1A1',
    fontFamily: Design.fonts.regular,
    fontSize: 15.5,
    lineHeight: 22,
    textAlign: 'center',
    paddingHorizontal: 8,
  },
  voidActionsBottom: {
    width: '100%',
    gap: 12,
  },

  /* Primary Button (Close the app / Yes, I finished) */
  primaryButton: {
    width: '100%',
    minHeight: 54,
    paddingVertical: 14,
    paddingHorizontal: 22,
    borderRadius: 999,
    backgroundColor: '#E6EAF1',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryButtonText: {
    color: '#080707',
    fontFamily: Design.fonts.semibold,
    fontSize: 15.5,
    letterSpacing: -0.1,
  },

  /* VoidSlideButton replica */
  sliderWrapper: {
    height: 54,
    width: '100%',
    borderRadius: 27,
    justifyContent: 'center',
    position: 'relative',
  },
  sliderWrapperDisabled: {
    opacity: 0.72,
  },
  sliderTrack: {
    height: 54,
    width: '100%',
    borderRadius: 27,
    backgroundColor: '#131214',
    borderWidth: 1,
    borderColor: 'rgba(252, 251, 253, 0.06)',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  sliderTextWrap: {
    paddingLeft: 56,
    paddingRight: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sliderLabel: {
    color: '#A6A1A1',
    fontFamily: Design.fonts.medium,
    fontSize: 14.5,
    letterSpacing: -0.2,
    textAlign: 'center',
  },
  sliderLabelDisabled: {
    color: '#8E898D',
  },
  sliderThumb: {
    position: 'absolute',
    left: 5,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#E6E4EA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sliderThumbDisabled: {
    backgroundColor: '#2A292E',
  },

  /* Time pills (pass-expired / anti-scroll) */
  timePillsHeader: {
    color: '#A6A1A1',
    fontFamily: Design.fonts.medium,
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 2,
  },
  timePillsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 6,
  },
  timePill: {
    flex: 1,
    height: 42,
    borderRadius: 999,
    backgroundColor: 'rgba(236, 240, 247, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(242, 246, 252, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  timePillSelected: {
    backgroundColor: '#E6EAF1',
    borderColor: '#E6EAF1',
  },
  timePillText: {
    color: '#A6A1A1',
    fontFamily: Design.fonts.semibold,
    fontSize: 14,
  },
  timePillTextSelected: {
    color: '#080707',
  },

  /* Reason chips (VoidScreen showAlternatives) */
  reasonContainer: {
    width: '100%',
    alignItems: 'center',
    gap: 10,
    marginBottom: 6,
  },
  reasonPromptTitle: {
    color: '#A6A1A1',
    fontFamily: Design.fonts.medium,
    fontSize: 14.5,
    textAlign: 'center',
  },
  reasonChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  reasonChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: 'rgba(236, 240, 247, 0.04)',
    borderWidth: 1,
    borderColor: 'rgba(242, 246, 252, 0.06)',
  },
  reasonChipSelected: {
    backgroundColor: 'rgba(242, 244, 248, 0.18)',
    borderColor: 'rgba(242, 246, 252, 0.42)',
  },
  reasonChipText: {
    color: '#A6A1A1',
    fontFamily: Design.fonts.medium,
    fontSize: 13,
  },
  reasonChipTextSelected: {
    color: '#FCFBFD',
    fontFamily: Design.fonts.semibold,
  },

  /* Hover warning pill (matches VoidAccessibilityService.java) */
  hoverPillOverlayWrap: {
    position: 'absolute',
    top: 10,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 10,
  },
  hoverPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(10, 10, 13, 0.9)',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(252, 251, 253, 0.44)',
    paddingVertical: 8,
    paddingLeft: 14,
    paddingRight: 10,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
    elevation: 10,
  },
  hoverPillDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#FCFBFD',
    marginRight: 8,
  },
  hoverPillLabel: {
    color: '#FCFBFD',
    fontFamily: Design.fonts.bold,
    fontSize: 13.5,
    marginRight: 10,
  },
  hoverStepBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(252, 251, 253, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 5,
  },
  hoverStepBtnText: {
    color: '#FCFBFD',
    fontFamily: Design.fonts.bold,
    fontSize: 16,
    lineHeight: 18,
  },
  hoverStepBtnTextDim: {
    color: 'rgba(252, 251, 253, 0.35)',
    fontFamily: Design.fonts.bold,
    fontSize: 16,
    lineHeight: 18,
  },
  hoverAddBtn: {
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: '#FCFBFD',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 5,
  },
  hoverAddBtnText: {
    color: '#080707',
    fontFamily: Design.fonts.bold,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  hoverExtendedPill: {
    position: 'absolute',
    bottom: 22,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: 'rgba(10, 10, 13, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(252, 251, 253, 0.16)',
  },
  hoverExtendedText: {
    color: '#FCFBFD',
    fontFamily: Design.fonts.medium,
    fontSize: 13,
  },

  /* Strict / Schedule */
  schedulePillWrap: {
    alignItems: 'center',
    paddingTop: 6,
  },
  schedulePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#161616',
    borderWidth: 1,
    borderColor: 'rgba(242, 244, 248, 0.06)',
  },
  schedulePillText: {
    color: '#FCFBFD',
    fontFamily: Design.fonts.medium,
    fontSize: 13.5,
    fontVariant: ['tabular-nums'],
  },
  strictModeNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
  },
  strictModeText: {
    color: '#A6A1A1',
    fontFamily: Design.fonts.medium,
    fontSize: 13.5,
  },

  /* Anti-scroll feed + full-screen overlay */
  feedViewport: {
    flex: 1,
    width: '100%',
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.025)',
    overflow: 'hidden',
    padding: 12,
  },
  feedTrack: {
    gap: 14,
  },
  feedCard: {
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.045)',
    padding: 12,
    gap: 10,
  },
  feedCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  feedAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(252, 251, 253, 0.18)',
  },
  feedLineShort: {
    width: '42%',
    height: 9,
    borderRadius: 4.5,
    backgroundColor: 'rgba(252, 251, 253, 0.22)',
  },
  feedMediaBox: {
    width: '100%',
    height: 92,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  swipeTouchDot: {
    position: 'absolute',
    right: 28,
    bottom: 84,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(252, 251, 253, 0.78)',
    borderWidth: 3,
    borderColor: 'rgba(252, 251, 253, 0.35)',
  },
  swipePill: {
    position: 'absolute',
    bottom: 14,
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(8, 7, 7, 0.9)',
    borderWidth: 1,
    borderColor: 'rgba(242, 244, 248, 0.1)',
  },
  swipePillText: {
    fontFamily: Design.fonts.semibold,
    fontSize: 13.5,
    color: '#FCFBFD',
    fontVariant: ['tabular-nums'],
  },
  antiScrollOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#080707',
    justifyContent: 'space-between',
    paddingTop: 16,
    paddingBottom: 14,
  },
});
