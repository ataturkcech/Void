import React, { useMemo, useRef, useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  PanResponder,
  GestureResponderEvent,
  PanResponderGestureState,
  Vibration,
  AccessibilityInfo,
  Platform,
} from 'react-native';
import { Canvas, Circle, Group, BlurMask } from '@shopify/react-native-skia';
import { MorphText } from './MorphText';

export interface DottedLightRingProps {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  label?: string;
  onChange: (val: number) => void;
  onCommit?: (val: number) => void;
  size?: number;
  adaptiveStepping?: boolean;
}

interface DotPoint {
  id: number;
  x: number;
  y: number;
  angle: number; // 0 at 12 o'clock, increasing clockwise to 2*PI
  ringIndex: number;
  baseRadius: number;
  maxRadius: number;
}

const DEFAULT_SIZE = 240;
const TWO_PI = 2 * Math.PI;

export const DottedLightRing: React.FC<DottedLightRingProps> = ({
  value,
  min = 1,
  max = 60,
  step = 1,
  unit = 'min',
  label,
  onChange,
  onCommit,
  size = DEFAULT_SIZE,
  adaptiveStepping = false,
}) => {
  const center = size / 2;
  const [reduceMotion, setReduceMotion] = useState(false);
  const prevReportedValue = useRef(value);

  const propsRef = useRef({
    value,
    min,
    max,
    step,
    unit,
    label,
    onChange,
    onCommit,
    size,
    center,
    adaptiveStepping,
    reduceMotion,
  });
  propsRef.current = {
    value,
    min,
    max,
    step,
    unit,
    label,
    onChange,
    onCommit,
    size,
    center,
    adaptiveStepping,
    reduceMotion,
  };

  const targetFraction = Math.max(0, Math.min(1, (value - min) / Math.max(1, max - min)));
  const targetAngle = Number.isFinite(targetFraction) ? targetFraction * TWO_PI : 0;

  const [visualSweepAngle, setVisualSweepAngle] = useState(0);
  const visualSweepAngleRef = useRef(0);
  visualSweepAngleRef.current = visualSweepAngle;

  const [entranceProgress, setEntranceProgress] = useState(0);
  const hasMountedRef = useRef(false);

  const animFrameRef = useRef<number | null>(null);
  const isDraggingRef = useRef(false);
  const lastUserInteractionTime = useRef(0);
  const lastHapticTimeRef = useRef(0);
  const touchOriginRef = useRef({ locationX: center, locationY: center });

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((enabled) => {
        if (mounted) {
          setReduceMotion(!!enabled);
          if (enabled) {
            setEntranceProgress(1);
            setVisualSweepAngle(targetAngle);
          }
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    prevReportedValue.current = value;
  }, [value]);

  // Smooth entrance & external value sweep animation
  useEffect(() => {
    if (isDraggingRef.current || Date.now() - lastUserInteractionTime.current < 260) {
      setVisualSweepAngle(targetAngle);
      setEntranceProgress(1);
      return;
    }

    if (reduceMotion) {
      setVisualSweepAngle(targetAngle);
      setEntranceProgress(1);
      return;
    }

    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }

    const isFirstSweep = !hasMountedRef.current;
    hasMountedRef.current = true;

    const startAngle = isFirstSweep ? 0 : visualSweepAngleRef.current;
    const diff = targetAngle - startAngle;
    const duration = isFirstSweep ? 440 : 300;

    if (!isFirstSweep && Math.abs(diff) < 0.001) {
      setVisualSweepAngle(targetAngle);
      setEntranceProgress(1);
      return;
    }

    const startTime = Date.now();

    const animate = () => {
      if (isDraggingRef.current) {
        animFrameRef.current = null;
        return;
      }
      const elapsed = Date.now() - startTime;
      const progress = Math.min(1, elapsed / duration);
      const easeOut = 1 - Math.pow(1 - progress, 4);
      const current = startAngle + diff * easeOut;

      setVisualSweepAngle(Number.isFinite(current) ? current : targetAngle);
      setEntranceProgress(isFirstSweep ? easeOut : 1);

      if (progress < 1) {
        animFrameRef.current = requestAnimationFrame(animate);
      } else {
        animFrameRef.current = null;
        setVisualSweepAngle(targetAngle);
        setEntranceProgress(1);
      }
    };

    animFrameRef.current = requestAnimationFrame(animate);

    return () => {
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
    };
  }, [targetAngle, reduceMotion]);

  // Precompute 4 concentric rings with cohesive, uniform dot sizes
  const scale = size / DEFAULT_SIZE;
  const { dots } = useMemo(() => {
    const ringRadii = [74 * scale, 85 * scale, 96 * scale, 107 * scale];
    const ringCounts = [48, 56, 64, 72];
    const uniformBaseR = 1.45 * scale;
    const uniformMaxR = 2.05 * scale;

    const allDots: DotPoint[] = [];
    let idCounter = 0;

    for (let r = 0; r < ringRadii.length; r++) {
      const radius = ringRadii[r];
      const count = ringCounts[r];
      const angularOffset = (r * Math.PI) / count + (r % 2 === 1 ? 0.035 : 0);

      for (let i = 0; i < count; i++) {
        const angle = (i / count) * TWO_PI + angularOffset;
        const normalizedAngle = ((angle % TWO_PI) + TWO_PI) % TWO_PI;
        const cartesianAngle = normalizedAngle - Math.PI / 2;
        const x = center + radius * Math.cos(cartesianAngle);
        const y = center + radius * Math.sin(cartesianAngle);

        allDots.push({
          id: idCounter++,
          x,
          y,
          angle: normalizedAngle,
          ringIndex: r,
          baseRadius: uniformBaseR,
          maxRadius: uniformMaxR,
        });
      }
    }

    allDots.sort((a, b) => a.angle - b.angle);
    return { dots: allDots };
  }, [scale, center]);

  const fireHaptic = useCallback((val: number) => {
    const now = Date.now();
    if (now - lastHapticTimeRef.current < 55) return;
    lastHapticTimeRef.current = now;
    try {
      if (Platform.OS === 'android') {
        Vibration.vibrate(val % 5 === 0 ? 14 : 6);
      } else {
        Vibration.vibrate(val % 5 === 0 ? 18 : 8);
      }
    } catch {}
  }, []);

  const getSnappedValue = useCallback((rawVal: number) => {
    const { min: curMin, max: curMax, step: curStep, adaptiveStepping: curAdaptive } = propsRef.current;
    if (!Number.isFinite(rawVal)) return curMin;
    const clamped = Math.max(curMin, Math.min(curMax, rawVal));
    let effectiveStep = curStep;
    if (curAdaptive && clamped > 15) {
      effectiveStep = 5;
    }
    const rounded = Math.round((clamped - curMin) / effectiveStep) * effectiveStep + curMin;
    return Math.max(curMin, Math.min(curMax, rounded));
  }, []);

  const handleTouchCoord = useCallback(
    (touchX: number, touchY: number, isFinal: boolean = false) => {
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }

      if (
        typeof touchX !== 'number' ||
        typeof touchY !== 'number' ||
        !Number.isFinite(touchX) ||
        !Number.isFinite(touchY)
      ) {
        if (isFinal) {
          isDraggingRef.current = false;
          propsRef.current.onCommit?.(prevReportedValue.current);
        }
        return;
      }

      const { center: curCenter, size: curSize, min: curMin, max: curMax, onChange: curOnChange, onCommit: curOnCommit } = propsRef.current;
      const dx = touchX - curCenter;
      const dy = touchY - curCenter;
      const dist = Math.hypot(dx, dy);

      if (!Number.isFinite(dist) || dist < 18 || dist > curSize * 1.1) {
        if (isFinal) {
          isDraggingRef.current = false;
          curOnCommit?.(prevReportedValue.current);
        }
        return;
      }

      let angle = Math.atan2(dy, dx) + Math.PI / 2;
      if (angle < 0) angle += TWO_PI;
      if (!Number.isFinite(angle)) return;

      const clampedAngle = Math.max(0, Math.min(TWO_PI, angle));
      setVisualSweepAngle(clampedAngle);
      setEntranceProgress(1);

      const rawValue = curMin + (clampedAngle / TWO_PI) * (curMax - curMin);
      const snapped = getSnappedValue(rawValue);

      if (Number.isFinite(snapped) && snapped !== prevReportedValue.current) {
        prevReportedValue.current = snapped;
        fireHaptic(snapped);
        curOnChange(snapped);
      }

      if (isFinal) {
        isDraggingRef.current = false;
        const finalTargetAngle = ((snapped - curMin) / Math.max(1, curMax - curMin)) * TWO_PI;
        setVisualSweepAngle(Number.isFinite(finalTargetAngle) ? finalTargetAngle : clampedAngle);
        curOnCommit?.(snapped);
      }
    },
    [fireHaptic, getSnappedValue]
  );

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponderCapture: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (evt: GestureResponderEvent) => {
        isDraggingRef.current = true;
        lastUserInteractionTime.current = Date.now();
        if (animFrameRef.current !== null) {
          cancelAnimationFrame(animFrameRef.current);
          animFrameRef.current = null;
        }
        const locX =
          typeof evt.nativeEvent.locationX === 'number' && Number.isFinite(evt.nativeEvent.locationX)
            ? evt.nativeEvent.locationX
            : center;
        const locY =
          typeof evt.nativeEvent.locationY === 'number' && Number.isFinite(evt.nativeEvent.locationY)
            ? evt.nativeEvent.locationY
            : center;
        touchOriginRef.current = { locationX: locX, locationY: locY };
        handleTouchCoord(locX, locY, false);
      },
      onPanResponderMove: (_evt: GestureResponderEvent, gestureState: PanResponderGestureState) => {
        lastUserInteractionTime.current = Date.now();
        const currentX = touchOriginRef.current.locationX + gestureState.dx;
        const currentY = touchOriginRef.current.locationY + gestureState.dy;
        handleTouchCoord(currentX, currentY, false);
      },
      onPanResponderRelease: (_evt: GestureResponderEvent, gestureState: PanResponderGestureState) => {
        lastUserInteractionTime.current = Date.now();
        const currentX = touchOriginRef.current.locationX + gestureState.dx;
        const currentY = touchOriginRef.current.locationY + gestureState.dy;
        handleTouchCoord(currentX, currentY, true);
      },
      onPanResponderTerminate: () => {
        isDraggingRef.current = false;
        if (animFrameRef.current !== null) {
          cancelAnimationFrame(animFrameRef.current);
          animFrameRef.current = null;
        }
        propsRef.current.onCommit?.(prevReportedValue.current);
      },
    })
  ).current;

  const falloffWindowRad = 0.16;

  const { litDots, unlitDots } = useMemo(() => {
    const safeSweep = Number.isFinite(visualSweepAngle)
      ? Math.max(0.001, Math.min(TWO_PI, visualSweepAngle))
      : 0.001;

    const lit: Array<DotPoint & { brightness: number; r: number }> = [];
    const unlit: Array<DotPoint & { r: number }> = [];

    for (const dot of dots) {
      let brightness = 0;
      if (dot.angle <= safeSweep) {
        brightness = 1;
      } else {
        const distPastSweep = dot.angle - safeSweep;
        if (distPastSweep < falloffWindowRad) {
          const t = distPastSweep / falloffWindowRad;
          brightness = Math.cos((t * Math.PI) / 2);
        }
      }

      const safeB = Number.isFinite(brightness) ? Math.max(0, Math.min(1, brightness)) : 0;
      const r = dot.baseRadius + (dot.maxRadius - dot.baseRadius) * safeB;

      if (safeB > 0.04) {
        lit.push({ ...dot, brightness: safeB, r });
      } else {
        unlit.push({ ...dot, r: dot.baseRadius });
      }
    }

    return { litDots: lit, unlitDots: unlit };
  }, [dots, visualSweepAngle]);

  const displayedNumericValue = useMemo(() => {
    const safeAngle = Number.isFinite(visualSweepAngle)
      ? Math.max(0, Math.min(TWO_PI, visualSweepAngle))
      : 0;
    const raw = min + (safeAngle / TWO_PI) * (max - min);
    return Number.isFinite(raw) ? Math.round(raw) : min;
  }, [visualSweepAngle, min, max]);

  return (
    <View
      style={[styles.container, { width: size, height: size }]}
      accessibilityRole="adjustable"
      accessibilityLabel={`${label || 'Duration'}: ${displayedNumericValue} ${unit}`}
      accessibilityValue={{ min, max, now: displayedNumericValue, text: `${displayedNumericValue} ${unit}` }}
      accessibilityActions={[
        { name: 'increment', label: 'Increment' },
        { name: 'decrement', label: 'Decrement' },
      ]}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'increment') {
          const next = Math.min(max, value + step);
          onChange(next);
          onCommit?.(next);
        } else if (event.nativeEvent.actionName === 'decrement') {
          const prev = Math.max(min, value - step);
          onChange(prev);
          onCommit?.(prev);
        }
      }}
    >
      <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
        {/* Unselected dots: same dot geometry, smaller size, muted #A6A1A1, zero glow */}
        <Group opacity={0.22 * (0.4 + 0.6 * entranceProgress)}>
          {unlitDots.map((dot) => (
            <Circle
              key={`unlit-${dot.id}`}
              cx={dot.x}
              cy={dot.y}
              r={dot.r}
              color="#A6A1A1"
            />
          ))}
        </Group>

        {/* Selected dots subtle #FCFBFD glow (matching VoidSlideButton thumb glow, scaled down) */}
        <Group opacity={0.36 * (0.4 + 0.6 * entranceProgress)}>
          <BlurMask blur={3.2 * scale} style="normal" />
          {litDots.map((dot) => (
            <Circle
              key={`glow-${dot.id}`}
              cx={dot.x}
              cy={dot.y}
              r={dot.r * 1.15}
              color="#FCFBFD"
              opacity={dot.brightness}
            />
          ))}
        </Group>

        {/* Selected dots crisp #FCFBFD cores */}
        <Group>
          {litDots.map((dot) => (
            <Circle
              key={`lit-${dot.id}`}
              cx={dot.x}
              cy={dot.y}
              r={dot.r}
              color="#FCFBFD"
              opacity={0.35 + 0.65 * dot.brightness}
            />
          ))}
        </Group>
      </Canvas>

      {/* Center Value with slow, clean MorphText animation */}
      <View style={styles.centerContainer} pointerEvents="none">
        <View style={styles.centerValueRow}>
          <MorphText
            text={displayedNumericValue}
            style={styles.centerValueText}
            duration={360}
          />
          {unit ? <Text style={styles.centerUnitText}> {unit}</Text> : null}
        </View>
        {label ? (
          <Text style={styles.centerLabelText} numberOfLines={1}>
            {label}
          </Text>
        ) : null}
      </View>

      <View style={StyleSheet.absoluteFill} {...panResponder.panHandlers} />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'transparent',
    position: 'relative',
  },
  centerContainer: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
    maxWidth: 120,
  },
  centerValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
  },
  centerValueText: {
    fontFamily: Platform.OS === 'ios' ? 'System' : 'sans-serif',
    fontWeight: '600',
    fontSize: 27,
    color: '#FCFBFD',
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  centerUnitText: {
    fontFamily: Platform.OS === 'ios' ? 'System' : 'sans-serif',
    fontWeight: '400',
    fontSize: 18,
    color: '#A6A1A1',
  },
  centerLabelText: {
    marginTop: 2,
    fontFamily: Platform.OS === 'ios' ? 'System' : 'sans-serif',
    fontWeight: '400',
    fontSize: 11.5,
    color: '#A6A1A1',
    textAlign: 'center',
  },
});
