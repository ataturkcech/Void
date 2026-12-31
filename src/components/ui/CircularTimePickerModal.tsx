import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  PanResponder,
  Vibration,
  useWindowDimensions,
} from 'react-native';
import Animated, {
  Easing,
  Extrapolation,
  SharedValue,
  cancelAnimation,
  interpolate,
  runOnJS,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Design } from '../../theme/design';
import { DottedLightRing } from './DottedLightRing';
import { VoidBottomSheet } from './VoidBottomSheet';

export type PickerUnit = 'minutes' | 'seconds' | 'passes' | 'hour' | 'time';
type ActiveColumn = 'hour' | 'minute' | null;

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

const EXPAND_EASE = Easing.bezier(0.22, 1, 0.36, 1);
const EXPAND_DURATION = 280;
const SLOT_HEIGHT = 48;
const VISIBLE_SLOTS = 5;

function projectMomentum(velocityPxPerSec: number, decelerationRate = 0.996): number {
  return ((velocityPxPerSec / 1000) * decelerationRate) / (1 - decelerationRate);
}

function wrapValue(val: number, maxVal: number): number {
  const count = maxVal + 1;
  return ((val % count) + count) % count;
}

interface WheelSlotProps {
  offset: number;
  centerIndex: number;
  maxValue: number;
  scrollOffset: SharedValue<number>;
  expand: SharedValue<number>;
  active: boolean;
  onTap: (targetIndex: number) => void;
}

const WheelSlot = React.memo(function WheelSlot({
  offset,
  centerIndex,
  maxValue,
  scrollOffset,
  expand,
  active,
  onTap,
}: WheelSlotProps) {
  const slotIndex = centerIndex + offset;
  const displayValue = wrapValue(slotIndex, maxValue);
  const labelText = String(displayValue).padStart(2, '0');

  const animatedContainerStyle = useAnimatedStyle(() => {
    const pos = scrollOffset.value / SLOT_HEIGHT;
    const dist = slotIndex - pos;
    const absDist = Math.abs(dist);

    // When collapsed (expand === 0), only the center slot (absDist < 0.5) stays visible
    const baseOpacity = interpolate(
      absDist,
      [0, 0.45, 1.1, 2.0, 2.5],
      [1.0, 0.58, 0.42, 0.16, 0.0],
      Extrapolation.CLAMP
    );
    const collapseMask = absDist < 0.45 ? 1 : expand.value;

    const translateY = dist * SLOT_HEIGHT * (absDist < 0.45 ? 1 : 0.35 + 0.65 * expand.value);
    const scale = interpolate(absDist, [0, 1, 2], [1.0, 0.76, 0.62], Extrapolation.CLAMP);

    return {
      opacity: baseOpacity * collapseMask,
      transform: [{ translateY }, { scale }],
    };
  }, [slotIndex]);

  const crispTextStyle = useAnimatedStyle(() => {
    const pos = scrollOffset.value / SLOT_HEIGHT;
    const absDist = Math.abs(slotIndex - pos);
    const crispOpacity = interpolate(absDist, [0, 0.28, 0.55], [1, 0.7, 0], Extrapolation.CLAMP);
    return { opacity: crispOpacity };
  }, [slotIndex]);

  const blurredTextStyle = useAnimatedStyle(() => {
    const pos = scrollOffset.value / SLOT_HEIGHT;
    const absDist = Math.abs(slotIndex - pos);
    const blurOpacity = interpolate(absDist, [0.22, 0.55], [0, 1], Extrapolation.CLAMP);
    return { opacity: blurOpacity };
  }, [slotIndex]);

  return (
    <Animated.View
      style={[styles.wheelSlotAbs, animatedContainerStyle]}
      pointerEvents={!active && offset !== 0 ? 'none' : 'box-none'}
    >
      <Pressable
        onPress={() => onTap(slotIndex)}
        disabled={!active && offset !== 0}
        style={styles.wheelSlotPressable}
        accessibilityRole="button"
        accessibilityLabel={labelText}
      >
        <Animated.Text style={[styles.timeDigitText, crispTextStyle]}>
          {labelText}
        </Animated.Text>
        <Animated.Text style={[styles.timeDigitText, styles.blurredDigitOverlay, blurredTextStyle]}>
          {labelText}
        </Animated.Text>
      </Pressable>
    </Animated.View>
  );
});

interface TimeWheelColumnProps {
  value: number;
  maxValue: number;
  active: boolean;
  onActivate: () => void;
  onChange: (nextVal: number) => void;
  accessibilityLabel: string;
}

function TimeWheelColumn({
  value,
  maxValue,
  active,
  onActivate,
  onChange,
  accessibilityLabel,
}: TimeWheelColumnProps) {
  const scrollOffset = useSharedValue(value * SLOT_HEIGHT);
  const expand = useSharedValue(active ? 1 : 0);
  const [centerIndex, setCenterIndex] = useState(value);

  const activeRef = useRef(active);
  activeRef.current = active;
  const onActivateRef = useRef(onActivate);
  onActivateRef.current = onActivate;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const maxValueRef = useRef(maxValue);
  maxValueRef.current = maxValue;
  const lastReportedValRef = useRef(value);

  const dragStartOffsetRef = useRef(value * SLOT_HEIGHT);
  const didDragRef = useRef(false);
  const isDraggingRef = useRef(false);
  const velSamplesRef = useRef<Array<{ dy: number; t: number }>>([]);

  useEffect(() => {
    cancelAnimation(expand);
    expand.value = withTiming(active ? 1 : 0, {
      duration: EXPAND_DURATION,
      easing: EXPAND_EASE,
    });
  }, [active, expand]);

  // Sync external value changes when not actively dragging
  useEffect(() => {
    if (isDraggingRef.current) return;
    const currentWrapped = wrapValue(Math.round(scrollOffset.value / SLOT_HEIGHT), maxValue);
    if (currentWrapped !== value) {
      cancelAnimation(scrollOffset);
      scrollOffset.value = value * SLOT_HEIGHT;
      setCenterIndex(value);
      lastReportedValRef.current = value;
    }
  }, [value, maxValue, scrollOffset]);

  const fireTick = useCallback(() => {
    try {
      Vibration.vibrate(5);
    } catch {}
  }, []);

  const handleIndexChange = useCallback(
    (rawIdx: number) => {
      setCenterIndex(rawIdx);
      const wrapped = wrapValue(rawIdx, maxValueRef.current);
      if (wrapped !== lastReportedValRef.current) {
        lastReportedValRef.current = wrapped;
        fireTick();
      }
    },
    [fireTick]
  );

  const commitSettledValue = useCallback((rawIdx: number) => {
    const wrapped = wrapValue(rawIdx, maxValueRef.current);
    lastReportedValRef.current = wrapped;
    onChangeRef.current(wrapped);
  }, []);

  useAnimatedReaction(
    () => Math.round(scrollOffset.value / SLOT_HEIGHT),
    (nextIdx, prevIdx) => {
      if (nextIdx !== prevIdx) {
        runOnJS(handleIndexChange)(nextIdx);
      }
    },
    [handleIndexChange]
  );

  const computeReleaseVelocity = useCallback((fallbackVyMs: number): number => {
    const samples = velSamplesRef.current;
    const now = Date.now();
    const recent = samples.filter((s) => now - s.t <= 100);
    if (recent.length >= 2) {
      const first = recent[0];
      const last = recent[recent.length - 1];
      const dt = (last.t - first.t) / 1000;
      if (dt > 0.008) {
        return (last.dy - first.dy) / dt;
      }
    }
    return fallbackVyMs * 1000;
  }, []);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gs) =>
        activeRef.current && Math.abs(gs.dy) > 3 && Math.abs(gs.dy) > Math.abs(gs.dx),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        isDraggingRef.current = true;
        didDragRef.current = false;
        cancelAnimation(scrollOffset);
        dragStartOffsetRef.current = scrollOffset.value;
        velSamplesRef.current = [{ dy: 0, t: Date.now() }];
      },
      onPanResponderMove: (_, gs) => {
        if (!activeRef.current) return;
        if (Math.abs(gs.dy) > 4) didDragRef.current = true;
        const now = Date.now();
        velSamplesRef.current.push({ dy: gs.dy, t: now });
        if (velSamplesRef.current.length > 6) {
          velSamplesRef.current.shift();
        }
        scrollOffset.value = dragStartOffsetRef.current - gs.dy;
      },
      onPanResponderRelease: (_, gs) => {
        isDraggingRef.current = false;
        const releaseVy = computeReleaseVelocity(gs.vy);

        if (!didDragRef.current) {
          if (!activeRef.current) {
            onActivateRef.current();
            return;
          }
          const snapped = Math.round(scrollOffset.value / SLOT_HEIGHT) * SLOT_HEIGHT;
          const targetIdx = Math.round(snapped / SLOT_HEIGHT);
          scrollOffset.value = withSpring(
            snapped,
            { damping: 26, stiffness: 200, mass: 0.9 },
            (finished) => {
              if (finished) runOnJS(commitSettledValue)(targetIdx);
            }
          );
          return;
        }

        const projected = scrollOffset.value + projectMomentum(-releaseVy, 0.996);
        const snappedTarget = Math.round(projected / SLOT_HEIGHT) * SLOT_HEIGHT;
        const targetIdx = Math.round(snappedTarget / SLOT_HEIGHT);

        scrollOffset.value = withSpring(
          snappedTarget,
          {
            velocity: -releaseVy,
            damping: 28,
            stiffness: 115,
            mass: 1.0,
          },
          (finished) => {
            if (finished) {
              runOnJS(commitSettledValue)(targetIdx);
            }
          }
        );
      },
      onPanResponderTerminate: () => {
        isDraggingRef.current = false;
        const snapped = Math.round(scrollOffset.value / SLOT_HEIGHT) * SLOT_HEIGHT;
        const targetIdx = Math.round(snapped / SLOT_HEIGHT);
        scrollOffset.value = withSpring(
          snapped,
          { damping: 26, stiffness: 200, mass: 0.9 },
          (finished) => {
            if (finished) runOnJS(commitSettledValue)(targetIdx);
          }
        );
      },
    })
  ).current;

  const handleTapSlot = useCallback(
    (targetIndex: number) => {
      if (!activeRef.current) {
        onActivateRef.current();
        return;
      }
      cancelAnimation(scrollOffset);
      scrollOffset.value = withSpring(
        targetIndex * SLOT_HEIGHT,
        { damping: 26, stiffness: 200, mass: 0.9 },
        (finished) => {
          if (finished) runOnJS(commitSettledValue)(targetIndex);
        }
      );
    },
    [scrollOffset, commitSettledValue]
  );

  return (
    <View
      style={styles.wheelColumn}
      {...(active ? panResponder.panHandlers : {})}
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
    >
      {[-2, -1, 0, 1, 2].map((offset) => (
        <WheelSlot
          key={offset}
          offset={offset}
          centerIndex={centerIndex}
          maxValue={maxValue}
          scrollOffset={scrollOffset}
          expand={expand}
          active={active}
          onTap={handleTapSlot}
        />
      ))}
      {!active && (
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onActivate}
          accessibilityRole="button"
          accessibilityLabel={`Select ${accessibilityLabel}`}
        />
      )}
    </View>
  );
}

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
  const { width, height } = useWindowDimensions();
  const dialSize = Math.max(185, Math.min(240, Math.round(height * 0.28), width - 72));
  const [selectedValue, setSelectedValue] = useState<number>(initialValue);
  const [selectedMinute, setSelectedMinute] = useState<number>(initialMinute);
  const [activeColumn, setActiveColumn] = useState<ActiveColumn>(null);

  const prevVisibleRef = useRef<boolean>(false);

  // Initialize state ONLY when visible flips from false -> true
  useEffect(() => {
    if (visible && !prevVisibleRef.current) {
      setSelectedValue(initialValue);
      setSelectedMinute(initialMinute);
      setActiveColumn(null);
    }
    prevVisibleRef.current = visible;
  }, [visible, initialValue, initialMinute]);

  const isTimeMode = unit === 'time' || unit === 'hour';

  // Active presets list: guarantee [5, 10, 15, 20, 30, 45, 60] when unit is minutes
  const activePresets = useMemo(() => {
    if (presets && presets.length > 0) return presets;
    if (unit === 'minutes') return [5, 10, 15, 20, 30, 45, 60];
    if (unit === 'seconds') return [5, 10, 15, 20, 30];
    if (unit === 'passes') return [3, 5, 8, 10, 15];
    return [5, 10, 15, 20, 30];
  }, [presets, unit]);

  return (
    <VoidBottomSheet
      visible={visible}
      onClose={onClose}
      useModal={useModal}
      sheetStyle={styles.sheetInner}
    >
      {({ dismiss, dragHandlers }) => {
        const handleDismiss = () => dismiss();
        const handleSave = () => {
          const finalVal = selectedValue;
          const finalMin = unit === 'time' ? selectedMinute : undefined;
          dismiss(() => onSave(finalVal, finalMin));
        };

        return (
          <>
            <View style={styles.dragArea} {...dragHandlers}>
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
            </View>

            {isTimeMode ? (
              <>
                <Pressable
                  style={styles.timeSelectorStage}
                  onPress={() => {
                    if (activeColumn !== null) setActiveColumn(null);
                  }}
                >
                  <View style={styles.timeDigitsRow}>
                    <TimeWheelColumn
                      value={selectedValue}
                      maxValue={23}
                      active={activeColumn === 'hour'}
                      onActivate={() => setActiveColumn('hour')}
                      onChange={setSelectedValue}
                      accessibilityLabel="Hour"
                    />

                    <Text style={styles.timeColonText}>:</Text>

                    <TimeWheelColumn
                      value={selectedMinute}
                      maxValue={59}
                      active={activeColumn === 'minute'}
                      onActivate={() => setActiveColumn('minute')}
                      onChange={setSelectedMinute}
                      accessibilityLabel="Minutes"
                    />
                  </View>
                </Pressable>

                <View style={styles.footer}>
                  <Pressable style={styles.cancelBtn} onPress={handleDismiss} accessibilityRole="button">
                    <Text style={styles.cancelText}>Cancel</Text>
                  </Pressable>

                  <Pressable style={styles.saveBtn} onPress={handleSave} accessibilityRole="button">
                    <Text style={styles.saveText}>Confirm</Text>
                  </Pressable>
                </View>
              </>
            ) : (
              <>
                <View style={styles.dialWrapper}>
                  <DottedLightRing
                    value={selectedValue}
                    min={min}
                    max={max}
                    step={step}
                    unit={
                      unit === 'minutes'
                        ? 'min'
                        : unit === 'seconds'
                        ? 's'
                        : unit === 'passes'
                        ? 'passes'
                        : ''
                    }
                    onChange={setSelectedValue}
                    size={dialSize}
                  />
                </View>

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

                <View style={styles.footer}>
                  <Pressable style={styles.cancelBtn} onPress={handleDismiss} accessibilityRole="button">
                    <Text style={styles.cancelText}>Cancel</Text>
                  </Pressable>

                  <Pressable style={styles.saveBtn} onPress={handleSave} accessibilityRole="button">
                    <Text style={styles.saveText}>Confirm</Text>
                  </Pressable>
                </View>
              </>
            )}
          </>
        );
      }}
    </VoidBottomSheet>
  );
}

const styles = StyleSheet.create({
  sheetInner: {
    paddingHorizontal: Design.spacing.xl,
    alignItems: 'center',
  },
  dragArea: {
    width: '100%',
    alignItems: 'center',
    paddingBottom: 4,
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
    borderColor: 'rgba(255, 255, 255, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 14,
    fontWeight: '600',
  },
  timeSelectorStage: {
    width: '100%',
    height: SLOT_HEIGHT * VISIBLE_SLOTS + 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: Design.spacing.sm,
  },
  timeDigitsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  wheelColumn: {
    width: 108,
    height: SLOT_HEIGHT * VISIBLE_SLOTS,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  wheelSlotAbs: {
    position: 'absolute',
    width: 108,
    height: SLOT_HEIGHT + 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  wheelSlotPressable: {
    width: 108,
    height: SLOT_HEIGHT + 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  timeDigitText: {
    fontFamily: Design.fonts.bold,
    fontWeight: '700',
    fontSize: 52,
    color: '#FCFBFD',
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  blurredDigitOverlay: {
    position: 'absolute',
    color: 'rgba(166, 161, 161, 0.45)',
    textShadowColor: 'rgba(166, 161, 161, 0.55)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
  },
  timeColonText: {
    fontFamily: Design.fonts.bold,
    fontWeight: '700',
    fontSize: 48,
    color: '#A6A1A1',
    marginBottom: 4,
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
    borderColor: 'rgba(255, 255, 255, 0.05)',
  },
  presetPillActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    borderColor: 'rgba(255, 255, 255, 0.22)',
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
    borderColor: 'rgba(255, 255, 255, 0.055)',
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
