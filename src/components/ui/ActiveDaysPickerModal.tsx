import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  Pressable,
  Platform,
  PanResponder,
  PanResponderGestureState,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  cancelAnimation,
  Easing,
  runOnJS,
} from 'react-native-reanimated';
import { BlurView } from 'expo-blur';
import { Design } from '../../theme/design';
import { VoidIcon } from './VoidIcon';

interface ActiveDaysPickerModalProps {
  visible: boolean;
  selectedDays: number[];
  onClose: () => void;
  onSave: (newDays: number[]) => void;
}

const INITIAL_SHEET_OFFSET = 550;
const EASY_EASE = Easing.bezier(0.25, 0.1, 0.25, 1.0);

const DAYS_DATA = [
  { dayIndex: 1, full: 'Monday' },
  { dayIndex: 2, full: 'Tuesday' },
  { dayIndex: 3, full: 'Wednesday' },
  { dayIndex: 4, full: 'Thursday' },
  { dayIndex: 5, full: 'Friday' },
  { dayIndex: 6, full: 'Saturday' },
  { dayIndex: 0, full: 'Sunday' },
];

export function ActiveDaysPickerModal({
  visible,
  selectedDays: initialDays,
  onClose,
  onSave,
}: ActiveDaysPickerModalProps) {
  const [days, setDays] = useState<number[]>(initialDays ?? [1, 2, 3, 4, 5]);

  const backdropOpacity = useSharedValue(0);
  const sheetTranslateY = useSharedValue(INITIAL_SHEET_OFFSET);
  const isAnimatingRef = useRef(false);
  const savedCallbackRef = useRef<(() => void) | null>(null);

  const runExitAnimation = useCallback(
    (afterCallback: () => void, swipeContext?: { velocityY: number }) => {
      if (isAnimatingRef.current) return;
      isAnimatingRef.current = true;
      savedCallbackRef.current = afterCallback;

      const currentY = sheetTranslateY.value;
      const isMidSwipe = swipeContext != null && currentY > 6;

      if (!isMidSwipe) {
        cancelAnimation(sheetTranslateY);
        cancelAnimation(backdropOpacity);
      }

      const remaining = Math.max(0, INITIAL_SHEET_OFFSET - currentY);
      const swipeDuration =
        remaining <= 0
          ? 160
          : Math.min(
              340,
              Math.max(
                120,
                ((remaining / INITIAL_SHEET_OFFSET) * 340) /
                  Math.max(swipeContext?.velocityY ?? 0.85, 0.85),
              ),
            );
      const duration = swipeContext ? swipeDuration : 360;
      const backdropDuration = swipeContext ? Math.min(280, duration + 20) : 340;

      backdropOpacity.value = withTiming(0, {
        duration: backdropDuration,
        easing: EASY_EASE,
      });

      sheetTranslateY.value = withTiming(
        INITIAL_SHEET_OFFSET,
        {
          duration,
          easing: EASY_EASE,
        },
        (finished) => {
          if (finished) {
            isAnimatingRef.current = false;
            const cb = savedCallbackRef.current;
            savedCallbackRef.current = null;
            if (cb) runOnJS(cb)();
          }
        },
      );
    },
    [backdropOpacity, sheetTranslateY],
  );

  const prevVisibleRef = useRef(false);

  useEffect(() => {
    if (visible && !prevVisibleRef.current) {
      isAnimatingRef.current = false;
      savedCallbackRef.current = null;
      setDays(initialDays ?? [1, 2, 3, 4, 5]);

      backdropOpacity.value = 0;
      sheetTranslateY.value = INITIAL_SHEET_OFFSET;

      backdropOpacity.value = withTiming(1, {
        duration: 360,
        easing: EASY_EASE,
      });

      sheetTranslateY.value = withTiming(0, {
        duration: 380,
        easing: EASY_EASE,
      });
    }
    prevVisibleRef.current = visible;
  }, [visible, initialDays, backdropOpacity, sheetTranslateY]);

  const handleDismiss = useCallback(() => {
    cancelAnimation(sheetTranslateY);
    cancelAnimation(backdropOpacity);
    sheetTranslateY.value = withTiming(INITIAL_SHEET_OFFSET, {
      duration: 200,
      easing: EASY_EASE,
    });
    backdropOpacity.value = withTiming(0, { duration: 160 });
    setTimeout(() => {
      onClose();
    }, 180);
  }, [onClose, sheetTranslateY, backdropOpacity]);

  const handleSave = useCallback(() => {
    const sorted = [...days].sort((a, b) => a - b);
    cancelAnimation(sheetTranslateY);
    cancelAnimation(backdropOpacity);
    sheetTranslateY.value = withTiming(INITIAL_SHEET_OFFSET, {
      duration: 200,
      easing: EASY_EASE,
    });
    backdropOpacity.value = withTiming(0, { duration: 160 });
    setTimeout(() => {
      onSave(sorted);
      onClose();
    }, 180);
  }, [days, onSave, onClose, sheetTranslateY, backdropOpacity]);

  const resetSheetPosition = useCallback(() => {
    cancelAnimation(sheetTranslateY);
    cancelAnimation(backdropOpacity);

    sheetTranslateY.value = withTiming(0, {
      duration: 300,
      easing: EASY_EASE,
    });

    backdropOpacity.value = withTiming(1, {
      duration: 280,
      easing: EASY_EASE,
    });
  }, [sheetTranslateY, backdropOpacity]);

  const runExitAnimationRef = useRef(runExitAnimation);
  runExitAnimationRef.current = runExitAnimation;

  const resetSheetPositionRef = useRef(resetSheetPosition);
  resetSheetPositionRef.current = resetSheetPosition;

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const sheetPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !isAnimatingRef.current,
      onStartShouldSetPanResponderCapture: () => false,
      onMoveShouldSetPanResponder: (_, gestureState: PanResponderGestureState) => {
        if (isAnimatingRef.current) return false;
        if (gestureState.dy <= 4) return false;
        if (gestureState.numberActiveTouches !== 1) return false;
        const absDx = Math.abs(gestureState.dx);
        const absDy = Math.abs(gestureState.dy);
        return absDy > 4 && absDx < absDy * 0.85 && gestureState.vy >= -0.1;
      },
      onMoveShouldSetPanResponderCapture: () => false,
      onPanResponderTerminationRequest: () => true,
      onPanResponderMove: (_, gestureState: PanResponderGestureState) => {
        if (gestureState.dy > 0) {
          const dampenedDy =
            gestureState.dy > 220
              ? 220 + (gestureState.dy - 220) * 0.35
              : gestureState.dy;
          sheetTranslateY.value = dampenedDy;
          backdropOpacity.value = Math.max(0.12, 1 - dampenedDy / 420);
        }
      },
      onPanResponderRelease: (_, gestureState: PanResponderGestureState) => {
        if (gestureState.dy > 130 || gestureState.vy > 0.55) {
          runExitAnimationRef.current(
            () => {
              if (onCloseRef.current) onCloseRef.current();
            },
            { velocityY: Math.max(gestureState.vy, 0.6) },
          );
        } else {
          resetSheetPositionRef.current();
        }
      },
    }),
  ).current;

  const backdropAnimatedStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  const sheetAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: sheetTranslateY.value }],
  }));

  const toggleDay = (dayIdx: number) => {
    setDays((prev) =>
      prev.includes(dayIdx) ? prev.filter((d) => d !== dayIdx) : [...prev, dayIdx],
    );
  };

  const isEveryDay = days.length === 7;
  const isWeekdays =
    days.length === 5 && [1, 2, 3, 4, 5].every((d) => days.includes(d));
  const isWeekends =
    days.length === 2 && [0, 6].every((d) => days.includes(d));

  const togglePresetEveryDay = () => {
    if (isEveryDay) {
      setDays([]);
    } else {
      setDays([0, 1, 2, 3, 4, 5, 6]);
    }
  };

  const togglePresetWeekdays = () => {
    if (isWeekdays) {
      setDays([]);
    } else {
      setDays([1, 2, 3, 4, 5]);
    }
  };

  const togglePresetWeekends = () => {
    if (isWeekends) {
      setDays([]);
    } else {
      setDays([0, 6]);
    }
  };

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={handleDismiss}>
      <View style={styles.modalOverlay}>
        <Animated.View style={[StyleSheet.absoluteFill, backdropAnimatedStyle]}>
          <BlurView
            tint="dark"
            intensity={65}
            blurMethod={Platform.OS === 'android' ? 'none' : undefined}
            style={StyleSheet.absoluteFill}
          />
          <Pressable style={styles.backdropPressable} onPress={handleDismiss} />
        </Animated.View>

        <Animated.View style={[styles.sheetContainer, sheetAnimatedStyle]}>
          <View style={styles.dragArea}>
            <View style={styles.dragHandleTouchZone} {...sheetPanResponder.panHandlers}>
              <View style={styles.dragHandle} />
            </View>
            <View style={styles.header}>
              <View style={styles.headerTitleCol}>
                <Text style={styles.title}>Active days</Text>
                <Text style={styles.subtitle}>
                  Choose days when focus schedule will automatically run
                </Text>
              </View>
              <Pressable onPress={handleDismiss} style={styles.closeBtn} hitSlop={12}>
                <VoidIcon name="x" size={18} color="rgba(255, 255, 255, 0.7)" />
              </Pressable>
            </View>
          </View>

          {/* Quick Presets Row - Two-way clickable */}
          <View style={styles.presetsRow}>
            <Pressable
              onPress={togglePresetEveryDay}
              style={[styles.presetPill, isEveryDay && styles.presetPillActive]}
            >
              <Text style={[styles.presetText, isEveryDay && styles.presetTextActive]}>
                Every day
              </Text>
            </Pressable>
            <Pressable
              onPress={togglePresetWeekdays}
              style={[styles.presetPill, isWeekdays && styles.presetPillActive]}
            >
              <Text style={[styles.presetText, isWeekdays && styles.presetTextActive]}>
                Weekdays
              </Text>
            </Pressable>
            <Pressable
              onPress={togglePresetWeekends}
              style={[styles.presetPill, isWeekends && styles.presetPillActive]}
            >
              <Text style={[styles.presetText, isWeekends && styles.presetTextActive]}>
                Weekends
              </Text>
            </Pressable>
          </View>

          {/* Days Grid - Clean list without Mon/Tue circles */}
          <View style={styles.daysList}>
            {DAYS_DATA.map(({ dayIndex, full }) => {
              const active = days.includes(dayIndex);
              return (
                <Pressable
                  key={dayIndex}
                  onPress={() => toggleDay(dayIndex)}
                  style={[styles.dayRow, active && styles.dayRowActive]}
                >
                  <Text style={[styles.dayFullText, active && styles.dayFullTextActive]}>
                    {full}
                  </Text>
                  <View style={[styles.checkbox, active && styles.checkboxActive]}>
                    {active && <VoidIcon name="check" size={14} color={Design.colors.accent} strokeWidth={2.6} />}
                  </View>
                </Pressable>
              );
            })}
          </View>

          {/* Footer */}
          <View style={styles.footer}>
            <Pressable style={styles.cancelBtn} onPress={handleDismiss}>
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>

            <Pressable style={styles.saveBtn} onPress={handleSave}>
              <Text style={styles.saveText}>Confirm</Text>
            </Pressable>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    backgroundColor: 'rgba(4, 4, 6, 0.40)',
  },
  backdropPressable: {
    ...StyleSheet.absoluteFill,
  },
  sheetContainer: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: 'rgba(16, 16, 20, 0.96)',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    paddingHorizontal: Design.spacing.xl,
    paddingTop: Design.spacing.xs,
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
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
    marginTop: 2,
  },
  headerTitleCol: {
    flex: 1,
    gap: 2,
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
  presetsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginTop: Design.spacing.md,
    marginBottom: Design.spacing.sm,
    width: '100%',
  },
  presetPill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetPillActive: {
    backgroundColor: `${Design.colors.accent}24`,
    borderColor: `${Design.colors.accent}66`,
  },
  presetText: {
    color: Design.colors.textMuted,
    fontFamily: Design.fonts.medium,
    fontSize: 13,
  },
  presetTextActive: {
    color: Design.colors.accent,
    fontFamily: Design.fonts.semibold,
  },
  daysList: {
    width: '100%',
    gap: 6,
    marginVertical: Design.spacing.sm,
  },
  dayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: Design.radius.md,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  dayRowActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  dayFullText: {
    color: Design.colors.textMuted,
    fontFamily: Design.fonts.medium,
    fontSize: 14.5,
  },
  dayFullTextActive: {
    color: Design.colors.text,
    fontFamily: Design.fonts.semibold,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderColor: Design.colors.accent,
  },
  footer: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: Design.spacing.md,
  },
  cancelBtn: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    color: Design.colors.textMuted,
    fontFamily: Design.fonts.medium,
    fontSize: 14,
  },
  saveBtn: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    backgroundColor: `${Design.colors.accent}24`,
    borderWidth: 1,
    borderColor: `${Design.colors.accent}66`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveText: {
    color: Design.colors.text,
    fontFamily: Design.fonts.semibold,
    fontSize: 14,
  },
});
