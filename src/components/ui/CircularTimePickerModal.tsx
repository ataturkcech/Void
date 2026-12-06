import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  Pressable,
  Platform,
  PanResponder,
  GestureResponderEvent,
  PanResponderGestureState,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  cancelAnimation,
  Easing,
} from 'react-native-reanimated';
import { BlurView } from 'expo-blur';
import { Design } from '../../theme/design';
import { DottedLightRing } from './DottedLightRing';
import { MorphText } from './MorphText';

export type PickerUnit = 'minutes' | 'seconds' | 'passes' | 'hour' | 'time';

interface CircularTimePickerModalProps {
  visible: boolean;
  title: string;
  subtitle?: string;
  value: number;
  initialMinute?: number;
  unit: PickerUnit;
  min?: number;
  max?: number;
  step?: number;
  presets?: number[];
  useModal?: boolean;
  onClose: () => void;
  onSave: (newValue: number, minuteValue?: number) => void;
}

const INITIAL_SHEET_OFFSET = 550;
const EASY_EASE = Easing.bezier(0.25, 0.1, 0.25, 1.0);

export function CircularTimePickerModal({
  visible,
  title,
  subtitle,
  value: initialValue,
  initialMinute = 0,
  unit,
  min = (unit === 'hour' || unit === 'time') ? 0 : 1,
  max = (unit === 'hour' || unit === 'time') ? 23 : 60,
  step = 1,
  presets = [],
  useModal = true,
  onClose,
  onSave,
}: CircularTimePickerModalProps) {
  const [selectedValue, setSelectedValue] = useState<number>(initialValue);
  const [selectedMinute, setSelectedMinute] = useState<number>(initialMinute);
  const [timeSubMode, setTimeSubMode] = useState<'hour' | 'minute'>('hour');

  const backdropOpacity = useSharedValue(0);
  const sheetTranslateY = useSharedValue(INITIAL_SHEET_OFFSET);
  const prevVisibleRef = useRef<boolean>(false);
  const isDismissingRef = useRef<boolean>(false);

  const handleDismiss = useCallback(() => {
    if (isDismissingRef.current) return;
    isDismissingRef.current = true;
    cancelAnimation(sheetTranslateY);
    cancelAnimation(backdropOpacity);
    sheetTranslateY.value = withTiming(INITIAL_SHEET_OFFSET, {
      duration: 200,
      easing: EASY_EASE,
    });
    backdropOpacity.value = withTiming(0, { duration: 160, easing: EASY_EASE });
    setTimeout(() => {
      isDismissingRef.current = false;
      onClose();
    }, 180);
  }, [onClose, sheetTranslateY, backdropOpacity]);

  const handleSave = useCallback(() => {
    if (isDismissingRef.current) return;
    isDismissingRef.current = true;
    const finalVal = selectedValue;
    const finalMin = unit === 'time' ? selectedMinute : undefined;
    cancelAnimation(sheetTranslateY);
    cancelAnimation(backdropOpacity);
    sheetTranslateY.value = withTiming(INITIAL_SHEET_OFFSET, {
      duration: 200,
      easing: EASY_EASE,
    });
    backdropOpacity.value = withTiming(0, { duration: 160, easing: EASY_EASE });
    setTimeout(() => {
      isDismissingRef.current = false;
      onSave(finalVal, finalMin);
    }, 180);
  }, [onSave, selectedValue, unit, selectedMinute, sheetTranslateY, backdropOpacity]);

  const sheetPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gestureState: PanResponderGestureState) => {
        return Math.abs(gestureState.dy) > 4;
      },
      onPanResponderGrant: () => {
        cancelAnimation(sheetTranslateY);
      },
      onPanResponderMove: (_, gestureState: PanResponderGestureState) => {
        if (gestureState.dy > 0) {
          // Direct 1:1 downward tracking
          sheetTranslateY.value = gestureState.dy;
          const ratio = Math.max(0, 1 - gestureState.dy / 360);
          backdropOpacity.value = ratio;
        } else {
          // Rubber-band resistance on upward pull
          sheetTranslateY.value = -Math.pow(Math.abs(gestureState.dy), 0.72) * 2.2;
        }
      },
      onPanResponderRelease: (_, gestureState: PanResponderGestureState) => {
        if (gestureState.dy > 80 || gestureState.vy > 0.4) {
          handleDismiss();
        } else {
          backdropOpacity.value = withTiming(1, { duration: 160 });
          sheetTranslateY.value = withTiming(0, {
            duration: 220,
            easing: EASY_EASE,
          });
        }
      },
      onPanResponderTerminate: () => {
        backdropOpacity.value = withTiming(1, { duration: 160 });
        sheetTranslateY.value = withTiming(0, {
          duration: 220,
          easing: EASY_EASE,
        });
      },
    }),
  ).current;

  // Run entrance animation and state initialization ONLY when visible flips from false -> true
  useEffect(() => {
    if (visible && !prevVisibleRef.current) {
      isDismissingRef.current = false;
      setSelectedValue(initialValue);
      setSelectedMinute(initialMinute);
      setTimeSubMode('hour');

      backdropOpacity.value = 0;
      sheetTranslateY.value = INITIAL_SHEET_OFFSET;

      backdropOpacity.value = withTiming(1, {
        duration: 240,
        easing: EASY_EASE,
      });

      sheetTranslateY.value = withTiming(0, {
        duration: 300,
        easing: EASY_EASE,
      });
    } else if (!visible) {
      isDismissingRef.current = false;
    }
    prevVisibleRef.current = visible;
  }, [visible, initialValue, initialMinute, backdropOpacity, sheetTranslateY]);

  const backdropAnimatedStyle = useAnimatedStyle(() => {
    return {
      opacity: backdropOpacity.value,
    };
  });

  const sheetAnimatedStyle = useAnimatedStyle(() => {
    return {
      transform: [{ translateY: sheetTranslateY.value }],
    };
  });

  const isTimeMode = unit === 'time' || unit === 'hour';

  // Active presets list: guarantee [5, 10, 15, 20, 30, 45, 60] when unit is minutes
  const activePresets = useMemo(() => {
    if (presets && presets.length > 0) return presets;
    if (unit === 'minutes') return [5, 10, 15, 20, 30, 45, 60];
    if (unit === 'seconds') return [5, 10, 15, 20, 30];
    if (unit === 'passes') return [3, 5, 8, 10, 15];
    return [5, 10, 15, 20, 30];
  }, [presets, unit]);

  if (!visible) return null;

  const content = (
    <View style={[styles.modalOverlay, !useModal && [StyleSheet.absoluteFill, { zIndex: 1000, elevation: 20 }]]}>
      {/* Stage 1 Backdrop */}
      <Animated.View style={[StyleSheet.absoluteFill, backdropAnimatedStyle]}>
        {Platform.OS === 'ios' ? (
          <BlurView
            tint="dark"
            intensity={50}
            style={StyleSheet.absoluteFill}
          />
        ) : (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(4, 4, 6, 0.78)' }]} />
        )}
        <Pressable style={styles.backdropPressable} onPress={handleDismiss} />
      </Animated.View>

      {/* Stage 2 Bottom Sheet */}
      <Animated.View
        style={[styles.sheetContainer, sheetAnimatedStyle]}
      >
          {/* Grab Bar — swipe-to-close on the handle */}
          <View style={styles.dragArea}>
            <View style={styles.dragHandleTouchZone} {...sheetPanResponder.panHandlers}>
              <View style={styles.dragHandle} />
            </View>
            <View style={styles.header}>
              <View style={styles.headerTitleCol}>
                <Text style={styles.title}>{title}</Text>
                {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
              </View>
              <Pressable
                onPress={handleDismiss}
                style={styles.closeBtn}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel="Close picker"
              >
                <Text style={styles.closeBtnText}>✕</Text>
              </Pressable>
            </View>

            {/* Segmented Mode Selector for 24h Time Mode (Hours vs Minutes) */}
            {isTimeMode && (
              <View style={styles.segmentToggleContainer}>
                <Pressable
                  onPress={() => setTimeSubMode('hour')}
                  style={[
                    styles.segmentTab,
                    timeSubMode === 'hour' && styles.segmentTabActive,
                  ]}
                >
                  <MorphText
                    text={`Hours (${String(selectedValue).padStart(2, '0')})`}
                    style={[
                      styles.segmentTabText,
                      timeSubMode === 'hour' && styles.segmentTabTextActive,
                    ]}
                    duration={360}
                  />
                </Pressable>

                <Pressable
                  onPress={() => setTimeSubMode('minute')}
                  style={[
                    styles.segmentTab,
                    timeSubMode === 'minute' && styles.segmentTabActive,
                  ]}
                >
                  <MorphText
                    text={`Minutes (${String(selectedMinute).padStart(2, '0')})`}
                    style={[
                      styles.segmentTabText,
                      timeSubMode === 'minute' && styles.segmentTabTextActive,
                    ]}
                    duration={360}
                  />
                </Pressable>
              </View>
            )}
          </View>

          {/* Hero Dial Container: Dotted Light Ring Component */}
          <View style={styles.dialWrapper}>
            <DottedLightRing
              value={isTimeMode ? (timeSubMode === 'hour' ? selectedValue : selectedMinute) : selectedValue}
              min={isTimeMode ? 0 : min}
              max={isTimeMode ? (timeSubMode === 'hour' ? 23 : 59) : max}
              step={step}
              unit={
                unit === 'minutes'
                  ? 'min'
                  : unit === 'seconds'
                  ? 's'
                  : unit === 'passes'
                  ? 'passes'
                  : isTimeMode
                  ? timeSubMode === 'hour'
                    ? 'h'
                    : 'm'
                  : ''
              }
              label={isTimeMode ? (timeSubMode === 'hour' ? 'Hour' : 'Minute') : subtitle}
              onChange={(newVal) => {
                if (isTimeMode) {
                  if (timeSubMode === 'hour') setSelectedValue(newVal);
                  else setSelectedMinute(newVal);
                } else {
                  setSelectedValue(newVal);
                }
              }}
              size={240}
            />
          </View>

          {/* Quick Presets Row */}
          {isTimeMode ? (
            <View style={styles.presetsRow}>
              {timeSubMode === 'hour' ? (
                (presets.length > 0 ? presets : [6, 8, 9, 12, 17, 22]).map((hVal) => (
                  <Pressable
                    key={hVal}
                    onPress={() => setSelectedValue(hVal)}
                    style={[
                      styles.presetPill,
                      selectedValue === hVal && styles.presetPillActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.presetText,
                        selectedValue === hVal && styles.presetTextActive,
                      ]}
                    >
                      {String(hVal).padStart(2, '0')}:00
                    </Text>
                  </Pressable>
                ))
              ) : (
                [0, 15, 30, 45].map((mVal) => (
                  <Pressable
                    key={mVal}
                    onPress={() => setSelectedMinute(mVal)}
                    style={[
                      styles.presetPill,
                      selectedMinute === mVal && styles.presetPillActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.presetText,
                        selectedMinute === mVal && styles.presetTextActive,
                      ]}
                    >
                      :{String(mVal).padStart(2, '0')}
                    </Text>
                  </Pressable>
                ))
              )}
            </View>
          ) : (
            <View style={styles.presetsRow}>
              {activePresets.map((presetVal) => {
                const isSelected = selectedValue === presetVal;
                let presetLabel = `${presetVal}`;
                if (unit === 'minutes') presetLabel = `${presetVal}m`;
                else if (unit === 'seconds') presetLabel = `${presetVal}s`;

                return (
                  <Pressable
                    key={presetVal}
                    onPress={() => setSelectedValue(presetVal)}
                    style={[
                      styles.presetPill,
                      isSelected && styles.presetPillActive,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={`Set to ${presetLabel}`}
                  >
                    <Text
                      style={[
                        styles.presetText,
                        isSelected && styles.presetTextActive,
                      ]}
                    >
                      {presetLabel}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}

          {/* Action Footer */}
          <View style={styles.footer}>
            <Pressable style={styles.cancelBtn} onPress={handleDismiss} accessibilityRole="button">
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>

            <Pressable style={styles.saveBtn} onPress={handleSave} accessibilityRole="button">
              <Text style={styles.saveText}>Confirm</Text>
            </Pressable>
          </View>
        </Animated.View>
      </View>
  );

  if (!useModal) {
    return content;
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={handleDismiss}
    >
      {content}
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  backdropPressable: {
    ...StyleSheet.absoluteFill,
  },
  sheetContainer: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: 'rgba(16, 16, 20, 0.94)',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    paddingHorizontal: Design.spacing.xl,
    paddingTop: Design.spacing.xs,
    paddingBottom: Platform.OS === 'ios' ? 36 : 28,
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -10 },
    shadowOpacity: 0.4,
    shadowRadius: 24,
    elevation: 16,
  },
  dragArea: {
    width: '100%',
    alignItems: 'center',
    paddingTop: 4,
    paddingBottom: 4,
  },
  dragHandleTouchZone: {
    width: '100%',
    alignItems: 'center',
    paddingVertical: 12,
  },
  dragHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
  },
  header: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  headerTitleCol: {
    flex: 1,
  },
  title: {
    color: Design.colors.text,
    fontFamily: Design.fonts.bold,
    fontSize: 20,
    letterSpacing: -0.4,
  },
  subtitle: {
    color: Design.colors.textMuted,
    fontFamily: Design.fonts.regular,
    fontSize: 12.5,
    marginTop: 2,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 14,
    fontWeight: '600',
  },
  segmentToggleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 20,
    padding: 3,
    marginTop: 14,
    width: '100%',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  segmentTab: {
    flex: 1,
    paddingVertical: 7,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 17,
  },
  segmentTabActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
  },
  segmentTabText: {
    color: Design.colors.textMuted,
    fontFamily: Design.fonts.medium,
    fontSize: 13,
  },
  segmentTabTextActive: {
    color: Design.colors.text,
    fontFamily: Design.fonts.semibold,
  },
  dialWrapper: {
    marginVertical: Design.spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'center',
    marginVertical: Design.spacing.sm,
    width: '100%',
  },
  presetPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.10)',
  },
  presetPillActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    borderColor: 'rgba(255, 255, 255, 0.35)',
  },
  presetText: {
    color: Design.colors.textMuted,
    fontFamily: Design.fonts.medium,
    fontSize: 13,
  },
  presetTextActive: {
    color: '#FFFFFF',
    fontFamily: Design.fonts.semibold,
  },
  footer: {
    flexDirection: 'row',
    gap: Design.spacing.md,
    width: '100%',
    marginTop: Design.spacing.lg,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    color: '#A6A1A1',
    fontFamily: Design.fonts.medium,
    fontSize: 15,
  },
  saveBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 18,
    backgroundColor: '#FCFBFD',
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveText: {
    color: '#080707',
    fontFamily: Design.fonts.bold,
    fontSize: 15,
  },
});
