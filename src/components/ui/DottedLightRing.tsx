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
import { Design } from '../../theme/design';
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
  baseRadius: number;
  maxRadius: number;
  unlitOpacity: number;
  isBrightStar: boolean;
  phaseX: number;
  phaseY: number;
  speedX: number;
  speedY: number;
  ampX: number;
  ampY: number;
}

const DEFAULT_SIZE = 240;
const TWO_PI = 2 * Math.PI;

/** Deterministic Mulberry32 PRNG so the organic constellation stays stable across renders */
function createSeededRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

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

  // Gentle live per-dot floating driven by rAF (~30fps) so Skia circles always animate smoothly
  const [floatTime, setFloatTime] = useState(0);

  useEffect(() => {
    if (reduceMotion) {
      setFloatTime(0);
      return;
    }

    let rafId: number | null = null;
    const startMs = Date.now();
    let lastUpdateMs = 0;

    const tick = () => {
      const now = Date.now();
      if (now - lastUpdateMs >= 32) {
        lastUpdateMs = now;
        setFloatTime((now - startMs) / 1000);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [reduceMotion]);

  const animFrameRef = useRef<number | null>(null);
  const isDraggingRef = useRef(false);
  const lastDragAngleRef = useRef<number | null>(null);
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

  // Precompute an organic "messy-organized" annular constellation of dots
  // using deterministic Poisson-disc-style spacing and per-star shade variation.
  const scale = size / DEFAULT_SIZE;
  const { dots } = useMemo(() => {
    const innerR = 68 * scale;
    const outerR = 110 * scale;
    const minSpacing = 9.0 * scale;
    const minSpacingSq = minSpacing * minSpacing;
    const targetCount = 195;
    const maxAttempts = 4500;

    const rng = createSeededRng(42071);
    const allDots: DotPoint[] = [];

    for (let attempt = 0; attempt < maxAttempts && allDots.length < targetCount; attempt++) {
      // Sample area-uniformly within the annulus, with slight Gaussian-like bias toward the band center
      const u = rng();
      const v = rng();
      const rMix = (u + v) * 0.5;
      const radius = innerR + rMix * (outerR - innerR);
      const angle = rng() * TWO_PI;

      const cartesianAngle = angle - Math.PI / 2;
      const x = center + radius * Math.cos(cartesianAngle);
      const y = center + radius * Math.sin(cartesianAngle);

      // Enforce minimum spacing so dots never overlap or clump awkwardly
      let tooClose = false;
      for (let j = 0; j < allDots.length; j++) {
        const dx = allDots[j].x - x;
        const dy = allDots[j].y - y;
        if (dx * dx + dy * dy < minSpacingSq) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      const sizeJitter = 0.84 + rng() * 0.34;
      const shadeRoll = rng();
      // Varied unselected star shades: some dimmer grey, some noticeably lighter
      const unlitOpacity = 0.22 + Math.pow(shadeRoll, 1.35) * 0.44;
      const isBrightStar = shadeRoll > 0.62;

      allDots.push({
        id: allDots.length,
        x,
        y,
        angle,
        baseRadius: 2.15 * scale * sizeJitter,
        maxRadius: 3.15 * scale * sizeJitter,
        unlitOpacity,
        isBrightStar,
        phaseX: rng() * TWO_PI,
        phaseY: rng() * TWO_PI,
        speedX: 0.75 + rng() * 0.65,
        speedY: 0.75 + rng() * 0.65,
        ampX: (2.0 + rng() * 1.4) * scale,
        ampY: (2.0 + rng() * 1.4) * scale,
      });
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
    (touchX: number, touchY: number, isFinal: boolean = false, isMove: boolean = false) => {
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
          lastDragAngleRef.current = null;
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
          lastDragAngleRef.current = null;
          curOnCommit?.(prevReportedValue.current);
        }
        return;
      }

      let angle = Math.atan2(dy, dx) + Math.PI / 2;
      if (angle < 0) angle += TWO_PI;
      if (!Number.isFinite(angle)) return;

      // Prevent crossing the 12 o'clock boundary directly between min and max while sliding
      if (isMove && lastDragAngleRef.current !== null) {
        const prevAngle = lastDragAngleRef.current;
        if (prevAngle > TWO_PI * 0.65 && angle < TWO_PI * 0.35) {
          angle = TWO_PI;
        } else if (prevAngle < TWO_PI * 0.35 && angle > TWO_PI * 0.65) {
          angle = 0;
        }
      }

      const clampedAngle = Math.max(0, Math.min(TWO_PI, angle));
      lastDragAngleRef.current = clampedAngle;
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
        lastDragAngleRef.current = null;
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
        lastDragAngleRef.current = null;
        handleTouchCoord(locX, locY, false, false);
      },
      onPanResponderMove: (_evt: GestureResponderEvent, gestureState: PanResponderGestureState) => {
        lastUserInteractionTime.current = Date.now();
        const currentX = touchOriginRef.current.locationX + gestureState.dx;
        const currentY = touchOriginRef.current.locationY + gestureState.dy;
        handleTouchCoord(currentX, currentY, false, true);
      },
      onPanResponderRelease: (_evt: GestureResponderEvent, gestureState: PanResponderGestureState) => {
        lastUserInteractionTime.current = Date.now();
        const currentX = touchOriginRef.current.locationX + gestureState.dx;
        const currentY = touchOriginRef.current.locationY + gestureState.dy;
        handleTouchCoord(currentX, currentY, true, true);
      },
      onPanResponderTerminate: () => {
        isDraggingRef.current = false;
        lastDragAngleRef.current = null;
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

    const lit: Array<DotPoint & { brightness: number; r: number; fx: number; fy: number }> = [];
    const unlit: Array<DotPoint & { r: number; fx: number; fy: number }> = [];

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
      const fx = dot.x + Math.sin(floatTime * dot.speedX + dot.phaseX) * dot.ampX;
      const fy = dot.y + Math.cos(floatTime * dot.speedY + dot.phaseY) * dot.ampY;

      if (safeB > 0.04) {
        lit.push({ ...dot, brightness: safeB, r, fx, fy });
      } else {
        unlit.push({ ...dot, r: dot.baseRadius, fx, fy });
      }
    }

    return { litDots: lit, unlitDots: unlit };
  }, [dots, visualSweepAngle, floatTime]);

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
        {/* Unselected dots: uniform #A6A1A1 grey, zero glow */}
        <Group opacity={0.28 * (0.4 + 0.6 * entranceProgress)}>
          {unlitDots.map((dot) => (
            <Circle
              key={`unlit-${dot.id}`}
              cx={dot.fx}
              cy={dot.fy}
              r={dot.r}
              color="#A6A1A1"
            />
          ))}
        </Group>

        {/* Selected dots subtle nebula halo */}
        <Group opacity={0.18 * (0.4 + 0.6 * entranceProgress)}>
          <BlurMask blur={5.5 * scale} style="normal" />
          {litDots.map((dot) => (
            <Circle
              key={`nebula-${dot.id}`}
              cx={dot.fx}
              cy={dot.fy}
              r={dot.r * 1.65}
              color="#7E8CE0"
              opacity={dot.brightness}
            />
          ))}
        </Group>

        {/* Selected dots inner #FCFBFD bloom */}
        <Group opacity={0.24 * (0.4 + 0.6 * entranceProgress)}>
          <BlurMask blur={2.8 * scale} style="normal" />
          {litDots.map((dot) => (
            <Circle
              key={`glow-${dot.id}`}
              cx={dot.fx}
              cy={dot.fy}
              r={dot.r * 1.18}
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
              cx={dot.fx}
              cy={dot.fy}
              r={dot.r}
              color="#FCFBFD"
              opacity={0.42 + 0.58 * dot.brightness}
            />
          ))}
        </Group>
      </Canvas>

      {/* Center Value with slow, clean MorphText animation (number + unit only) */}
      <View style={styles.centerContainer} pointerEvents="none">
        <View style={styles.centerValueRow}>
          <MorphText
            text={displayedNumericValue}
            style={styles.centerValueText}
            duration={360}
          />
          {unit ? <Text style={styles.centerUnitText}> {unit}</Text> : null}
        </View>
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
    fontFamily: Design.fonts.bold,
    fontWeight: '700',
    fontSize: 28,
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
