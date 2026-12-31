import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  BackHandler,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { BlurView } from 'expo-blur';
import { ChevronDown, ChevronUp, RotateCcw, X } from 'lucide-react-native';
import { Design } from '../../theme/design';
import {
  DEFAULT_OPENING_REASON_RULES,
  getOpeningReasonRule,
  type OpeningReasonMode,
  type OpeningReasonRule,
} from '../../types/void';
import { useVoidStore } from '../../store/useVoidStore';
import { useBlurTargetStore } from '../../store/useBlurTargetStore';
import { useBottomSheetPortalStore } from '../../store/useBottomSheetPortalStore';
import { AppBackground } from './AppBackground';
import { Toggle } from './Toggle';

interface OpeningReasonsSettingsModalProps {
  visible: boolean;
  onClose: () => void;
}

const DEFAULT_REASONS = [
  'Message someone',
  'Post something',
  'Check something specific',
  'Just checking',
];

const EXTEND_PRESETS = [1, 3, 5, 10, 15];

const ENTER_EASE = Easing.bezier(0.22, 1, 0.36, 1);
const EXIT_EASE = Easing.bezier(0.32, 0, 0.67, 0.9);

function OpeningReasonsSettingsContent({
  visible,
  onClose,
}: OpeningReasonsSettingsModalProps) {
  const customOpeningReasons = useVoidStore(
    (s) => s.settings.customOpeningReasons ?? DEFAULT_REASONS
  );
  const openingReasonRules = useVoidStore(
    (s) => s.settings.openingReasonRules ?? DEFAULT_OPENING_REASON_RULES
  );
  const updateSettings = useVoidStore((s) => s.updateSettings);
  const blurTarget = useBlurTargetStore((s) => s.blurTarget);

  const [expandedReason, setExpandedReason] = useState<string | null>(() => {
    const firstNonBlocking = customOpeningReasons.find(
      (r) => getOpeningReasonRule(r, openingReasonRules).mode === 'non_blocking'
    );
    return firstNonBlocking ?? customOpeningReasons[0] ?? null;
  });

  const isDismissingRef = useRef(false);

  const backdropOpacity = useSharedValue(0);
  const cardOpacity = useSharedValue(0);
  const cardScale = useSharedValue(0.95);
  const cardTranslateY = useSharedValue(12);

  useEffect(() => {
    if (!visible) return;
    isDismissingRef.current = false;

    cancelAnimation(backdropOpacity);
    cancelAnimation(cardOpacity);
    cancelAnimation(cardScale);
    cancelAnimation(cardTranslateY);

    backdropOpacity.value = withTiming(1, { duration: 210, easing: ENTER_EASE });
    cardOpacity.value = withTiming(1, { duration: 220, easing: ENTER_EASE });
    cardScale.value = withTiming(1, { duration: 240, easing: ENTER_EASE });
    cardTranslateY.value = withTiming(0, { duration: 240, easing: ENTER_EASE });
  }, [visible, backdropOpacity, cardOpacity, cardScale, cardTranslateY]);

  const dismiss = useCallback(() => {
    if (isDismissingRef.current) return;
    isDismissingRef.current = true;

    cancelAnimation(backdropOpacity);
    cancelAnimation(cardOpacity);
    cancelAnimation(cardScale);
    cancelAnimation(cardTranslateY);

    backdropOpacity.value = withTiming(0, { duration: 165, easing: EXIT_EASE });
    cardScale.value = withTiming(0.95, { duration: 165, easing: EXIT_EASE });
    cardTranslateY.value = withTiming(10, { duration: 165, easing: EXIT_EASE });
    cardOpacity.value = withTiming(0, { duration: 155, easing: EXIT_EASE }, (finished) => {
      if (finished) runOnJS(onClose)();
    });
  }, [backdropOpacity, cardOpacity, cardScale, cardTranslateY, onClose]);

  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      dismiss();
      return true;
    });
    return () => sub.remove();
  }, [visible, dismiss]);

  const updateRule = useCallback(
    (reason: string, patch: Partial<OpeningReasonRule>) => {
      const current = getOpeningReasonRule(reason, openingReasonRules);
      const nextRule: OpeningReasonRule = {
        ...current,
        ...patch,
      };
      const nextRules = {
        ...openingReasonRules,
        [reason]: nextRule,
      };
      updateSettings({ openingReasonRules: nextRules });
    },
    [openingReasonRules, updateSettings]
  );

  const handleSetMode = useCallback(
    (reason: string, mode: OpeningReasonMode) => {
      const current = getOpeningReasonRule(reason, openingReasonRules);
      updateRule(reason, {
        mode,
        extendMinutes: current.extendMinutes > 0 ? current.extendMinutes : 5,
        consumePass: mode === 'non_blocking' ? (current.mode === 'non_blocking' ? current.consumePass : false) : true,
      });
    },
    [openingReasonRules, updateRule]
  );

  const handleResetDefaults = useCallback(() => {
    updateSettings({ openingReasonRules: DEFAULT_OPENING_REASON_RULES });
  }, [updateSettings]);

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  const cardStyle = useAnimatedStyle(() => ({
    opacity: cardOpacity.value,
    transform: [
      { translateY: cardTranslateY.value },
      { scale: cardScale.value },
    ],
  }));

  if (!visible) return null;

  return (
    <View style={[StyleSheet.absoluteFill, styles.portalOverlay]}>
      <Animated.View style={[styles.backdrop, backdropStyle]}>
        <BlurView
          blurTarget={blurTarget}
          blurMethod={
            Platform.OS === 'android'
              ? blurTarget
                ? 'dimezisBlurView'
                : 'none'
              : undefined
          }
          intensity={18}
          blurReductionFactor={4}
          tint={Platform.OS === 'ios' ? 'systemChromeMaterialDark' : 'dark'}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.backdropScrim} />
        <Pressable style={StyleSheet.absoluteFill} onPress={dismiss} />
      </Animated.View>

      <View style={styles.centerContainer} pointerEvents="box-none">
        <Animated.View style={[styles.cardOuter, cardStyle]}>
          <AppBackground />

          <View style={styles.cardInner}>
            <View style={styles.header}>
              <View style={styles.headerTextWrap}>
                <Text style={styles.title}>Opening reasons settings</Text>
                <Text style={styles.subtitle}>
                  Set what Void does when you choose each reason
                </Text>
              </View>
              <Pressable
                style={styles.closeBtn}
                onPress={dismiss}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Close"
              >
                <X size={16} color="#A6A1A1" strokeWidth={2} />
              </Pressable>
            </View>

            <ScrollView
              style={styles.list}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
            >
              {customOpeningReasons.map((reason) => {
                const rule = getOpeningReasonRule(reason, openingReasonRules);
                const isNonBlocking = rule.mode === 'non_blocking';
                const isExpanded = expandedReason === reason;

                return (
                  <View
                    key={reason}
                    style={[
                      styles.reasonCard,
                      isExpanded && styles.reasonCardExpanded,
                    ]}
                  >
                    <Pressable
                      onPress={() => setExpandedReason(isExpanded ? null : reason)}
                      style={styles.reasonHeader}
                      accessibilityRole="button"
                      accessibilityLabel={`${reason}, ${isNonBlocking ? `hover warning, adds ${rule.extendMinutes} minutes` : 'standard blocking'}`}
                    >
                      <View style={styles.reasonTitleWrap}>
                        <Text style={styles.reasonTitle} numberOfLines={1}>
                          {reason}
                        </Text>
                        <Text
                          style={[
                            styles.reasonSummary,
                            isNonBlocking && styles.reasonSummaryActive,
                          ]}
                          numberOfLines={1}
                        >
                          {isNonBlocking
                            ? `Hover warning · +${rule.extendMinutes}m`
                            : 'Standard pass & block'}
                        </Text>
                      </View>
                      {isExpanded ? (
                        <ChevronUp size={16} color="#A6A1A1" strokeWidth={2} />
                      ) : (
                        <ChevronDown size={16} color="#A6A1A1" strokeWidth={2} />
                      )}
                    </Pressable>

                    {isExpanded && (
                      <View style={styles.expandedBody}>
                        <View style={styles.segmentedTrack}>
                          <Pressable
                            onPress={() => handleSetMode(reason, 'standard')}
                            style={[
                              styles.segmentedThumb,
                              !isNonBlocking && styles.segmentedThumbActive,
                            ]}
                            accessibilityRole="button"
                            accessibilityLabel="Standard pass and block"
                          >
                            <Text
                              style={[
                                styles.segmentedLabel,
                                !isNonBlocking && styles.segmentedLabelActive,
                              ]}
                            >
                              Standard
                            </Text>
                          </Pressable>

                          <Pressable
                            onPress={() => handleSetMode(reason, 'non_blocking')}
                            style={[
                              styles.segmentedThumb,
                              isNonBlocking && styles.segmentedThumbActive,
                            ]}
                            accessibilityRole="button"
                            accessibilityLabel="Hover warning without closing app"
                          >
                            <Text
                              style={[
                                styles.segmentedLabel,
                                isNonBlocking && styles.segmentedLabelActive,
                              ]}
                            >
                              Hover warning
                            </Text>
                          </Pressable>
                        </View>

                        {isNonBlocking ? (
                          <View style={styles.nonBlockingOptions}>
                            <Text style={styles.helperCopy}>
                              Keeps the app open without interrupting. When time expires, a top hover button lets you add extra time.
                            </Text>

                            <View style={styles.optionBlock}>
                              <Text style={styles.optionLabel}>Extra time on tap</Text>
                              <View style={styles.presetsRow}>
                                {EXTEND_PRESETS.map((mins) => {
                                  const active = rule.extendMinutes === mins;
                                  return (
                                    <Pressable
                                      key={mins}
                                      onPress={() => updateRule(reason, { extendMinutes: mins })}
                                      style={[
                                        styles.presetChip,
                                        active && styles.presetChipActive,
                                      ]}
                                      accessibilityRole="button"
                                      accessibilityLabel={`Add ${mins} minutes`}
                                    >
                                      <Text
                                        style={[
                                          styles.presetText,
                                          active && styles.presetTextActive,
                                        ]}
                                      >
                                        +{mins}m
                                      </Text>
                                    </Pressable>
                                  );
                                })}
                              </View>
                            </View>

                            <View style={styles.toggleRow}>
                              <View style={styles.toggleTextWrap}>
                                <Text style={styles.optionLabel}>Use a daily pass</Text>
                                <Text style={styles.toggleSub}>
                                  Off lets you finish even if passes are 0
                                </Text>
                              </View>
                              <Toggle
                                value={rule.consumePass === true}
                                onValueChange={(v) => updateRule(reason, { consumePass: v })}
                              />
                            </View>
                          </View>
                        ) : (
                          <Text style={styles.helperCopy}>
                            Uses your normal pass duration and blocks the app when time expires.
                          </Text>
                        )}
                      </View>
                    )}
                  </View>
                );
              })}
            </ScrollView>

            <View style={styles.footer}>
              <Pressable
                style={({ pressed }) => [styles.resetBtn, pressed && { opacity: 0.7 }]}
                onPress={handleResetDefaults}
                accessibilityRole="button"
                accessibilityLabel="Reset reason rules to defaults"
              >
                <RotateCcw size={16} color="#A6A1A1" strokeWidth={2} />
              </Pressable>

              <Pressable
                style={({ pressed }) => [styles.doneBtn, pressed && { opacity: 0.88 }]}
                onPress={dismiss}
                accessibilityRole="button"
                accessibilityLabel="Done"
              >
                <Text style={styles.doneBtnText}>Done</Text>
              </Pressable>
            </View>
          </View>
        </Animated.View>
      </View>
    </View>
  );
}

export const OpeningReasonsSettingsModal: React.FC<OpeningReasonsSettingsModalProps> = (props) => {
  const portalId = useId();
  const mount = useBottomSheetPortalStore((s) => s.mount);
  const unmount = useBottomSheetPortalStore((s) => s.unmount);

  useEffect(() => {
    if (props.visible) {
      mount(portalId, <OpeningReasonsSettingsContent {...props} />);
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
  portalOverlay: {
    flex: 1,
    zIndex: 1100,
    elevation: 24,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
  },
  backdropScrim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(4, 4, 6, 0.42)',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  cardOuter: {
    width: '100%',
    maxWidth: 400,
    maxHeight: '84%',
    backgroundColor: '#080707',
    borderRadius: 28,
    borderWidth: 1,
    borderColor: 'rgba(242, 244, 248, 0.055)',
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.45,
    shadowRadius: 28,
    elevation: 20,
  },
  cardInner: {
    padding: 20,
    gap: 14,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  headerTextWrap: {
    flex: 1,
  },
  title: {
    fontFamily: Design.fonts.semibold,
    fontSize: 19,
    color: '#FCFBFD',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontFamily: Design.fonts.regular,
    fontSize: 12.5,
    color: '#A6A1A1',
    marginTop: 3,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    maxHeight: 380,
  },
  listContent: {
    gap: 8,
    paddingVertical: 2,
  },
  reasonCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    overflow: 'hidden',
  },
  reasonCardExpanded: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderColor: 'rgba(252, 251, 253, 0.12)',
  },
  reasonHeader: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 10,
  },
  reasonTitleWrap: {
    flex: 1,
    gap: 2,
  },
  reasonTitle: {
    fontFamily: Design.fonts.medium,
    fontSize: 14.5,
    color: '#FCFBFD',
  },
  reasonSummary: {
    fontFamily: Design.fonts.regular,
    fontSize: 12,
    color: '#A6A1A1',
  },
  reasonSummaryActive: {
    color: '#FCFBFD',
    opacity: 0.85,
  },
  expandedBody: {
    paddingHorizontal: 14,
    paddingBottom: 14,
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
    paddingTop: 12,
  },
  segmentedTrack: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    gap: 4,
  },
  segmentedThumb: {
    flex: 1,
    height: 34,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentedThumbActive: {
    backgroundColor: '#FCFBFD',
  },
  segmentedLabel: {
    fontFamily: Design.fonts.medium,
    fontSize: 12.5,
    color: '#A6A1A1',
  },
  segmentedLabelActive: {
    fontFamily: Design.fonts.semibold,
    color: '#080707',
  },
  nonBlockingOptions: {
    gap: 12,
  },
  helperCopy: {
    fontFamily: Design.fonts.regular,
    fontSize: 12,
    lineHeight: 17,
    color: '#A6A1A1',
  },
  optionBlock: {
    gap: 8,
  },
  optionLabel: {
    fontFamily: Design.fonts.medium,
    fontSize: 12.5,
    color: '#FCFBFD',
  },
  presetsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  presetChip: {
    flex: 1,
    height: 34,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetChipActive: {
    backgroundColor: '#FCFBFD',
    borderColor: '#FCFBFD',
  },
  presetText: {
    fontFamily: Design.fonts.medium,
    fontSize: 12.5,
    color: '#A6A1A1',
    fontVariant: ['tabular-nums'],
  },
  presetTextActive: {
    fontFamily: Design.fonts.semibold,
    color: '#080707',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingTop: 2,
  },
  toggleTextWrap: {
    flex: 1,
    gap: 2,
  },
  toggleSub: {
    fontFamily: Design.fonts.regular,
    fontSize: 11.5,
    color: '#A6A1A1',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
  },
  resetBtn: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.045)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneBtn: {
    paddingVertical: 10,
    paddingHorizontal: 22,
    borderRadius: 14,
    backgroundColor: '#FCFBFD',
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneBtnText: {
    fontFamily: Design.fonts.semibold,
    fontSize: 14,
    color: '#080707',
  },
});
