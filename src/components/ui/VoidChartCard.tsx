import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Dimensions,
  Pressable,
  GestureResponderEvent,
} from 'react-native';
import Svg, {
  Path,
  Line,
  Circle,
  G,
} from 'react-native-svg';
import { Design } from '../../theme/design';

export interface HourlyDataPoint {
  hour: number; // 0 to 24
  openings: number;
}

export interface ChartSessionDot {
  id?: string;
  timestamp: number;
  resisted: boolean;
}

interface VoidChartCardProps {
  title?: string;
  totalOpenings?: number;
  data?: HourlyDataPoint[];
  sessions?: ChartSessionDot[];
}

const CARD_BG = '#161616';

const EMPTY_HOURLY_DATA: HourlyDataPoint[] = Array.from({ length: 25 }, (_, hour) => ({
  hour,
  openings: 0,
}));

const X_TICKS = [
  { label: '00:00', hour: 0 },
  { label: '04:00', hour: 4 },
  { label: '08:00', hour: 8 },
  { label: '12:00', hour: 12 },
  { label: '16:00', hour: 16 },
  { label: '20:00', hour: 20 },
  { label: '24:00', hour: 24 },
];

interface BezierSegment {
  p1x: number;
  p1y: number;
  cp1x: number;
  cp1y: number;
  cp2x: number;
  cp2y: number;
  p2x: number;
  p2y: number;
}

function cubicAt(t: number, p0: number, p1: number, p2: number, p3: number): number {
  const mt = 1 - t;
  return (
    mt * mt * mt * p0 +
    3 * mt * mt * t * p1 +
    3 * mt * t * t * p2 +
    t * t * t * p3
  );
}

function evaluateYOnCurve(x: number, segments: BezierSegment[], fallbackY: number): number {
  if (segments.length === 0) return fallbackY;
  const first = segments[0];
  if (x <= first.p1x) return first.p1y;
  const last = segments[segments.length - 1];
  if (x >= last.p2x) return last.p2y;

  const seg = segments.find((s) => x >= s.p1x && x <= s.p2x);
  if (!seg) return fallbackY;

  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 16; i++) {
    const mid = (lo + hi) * 0.5;
    const mx = cubicAt(mid, seg.p1x, seg.cp1x, seg.cp2x, seg.p2x);
    if (mx < x) lo = mid;
    else hi = mid;
  }
  const t = (lo + hi) * 0.5;
  return cubicAt(t, seg.p1y, seg.cp1y, seg.cp2y, seg.p2y);
}

function formatSessionTime(timestamp: number): string {
  const d = new Date(timestamp);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export const VoidChartCard: React.FC<VoidChartCardProps> = ({
  title = 'Openings During\nDay',
  data = EMPTY_HOURLY_DATA,
  sessions = [],
}) => {
  const screenWidth = Dimensions.get('window').width;
  const cardWidth = screenWidth - 32;
  const cardHeight = 216;

  // Layout boundaries inside the SVG chart
  const paddingLeft = 28;
  const paddingRight = 46;
  const paddingTop = 50;
  const paddingBottom = 28;

  const innerWidth = cardWidth - paddingLeft - paddingRight;
  const innerHeight = cardHeight - paddingTop - paddingBottom;

  const minHour = 0;
  const maxHour = 24;

  // Determine scale for Y-axis
  const rawMax = Math.max(4, ...data.map((d) => d.openings));
  const maxVal = Math.max(8, Math.ceil(rawMax / 4) * 4);

  const yTicks = useMemo(() => {
    const step = maxVal / 4;
    return [
      { label: `${maxVal}`, val: maxVal },
      { label: `${Math.round(step * 3)}`, val: step * 3 },
      { label: `${Math.round(step * 2)}`, val: step * 2 },
      { label: `${Math.round(step * 1)}`, val: step * 1 },
    ];
  }, [maxVal]);

  const getX = (hour: number) => {
    const clamped = Math.max(minHour, Math.min(hour, maxHour));
    return paddingLeft + ((clamped - minHour) / (maxHour - minHour)) * innerWidth;
  };

  const getY = (val: number) => {
    const clamped = Math.max(0, Math.min(val, maxVal));
    return paddingTop + innerHeight - (clamped / maxVal) * innerHeight;
  };

  const baselineY = getY(0);
  const verticalAxisX = paddingLeft + innerWidth;

  // Generate smooth cubic bezier curve + segments for exact dot placement
  const { pathD, segments } = useMemo(() => {
    const sorted = [...data]
      .filter((d) => d.hour >= minHour && d.hour <= maxHour)
      .sort((a, b) => a.hour - b.hour);

    if (sorted.length === 0) {
      return { pathD: '', segments: [] as BezierSegment[] };
    }

    const points = sorted.map((pt) => ({
      x: getX(pt.hour),
      y: getY(pt.openings),
    }));

    if (points.length === 1) {
      return {
        pathD: `M ${points[0].x} ${points[0].y}`,
        segments: [] as BezierSegment[],
      };
    }

    let pD = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
    const segs: BezierSegment[] = [];

    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[Math.max(i - 1, 0)];
      const p1 = points[i];
      const p2 = points[i + 1];
      const p3 = points[Math.min(i + 2, points.length - 1)];

      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = Math.max(paddingTop, Math.min(baselineY, p1.y + (p2.y - p0.y) / 6));

      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = Math.max(paddingTop, Math.min(baselineY, p2.y - (p3.y - p1.y) / 6));

      pD += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
      segs.push({
        p1x: p1.x,
        p1y: p1.y,
        cp1x,
        cp1y,
        cp2x,
        cp2y,
        p2x: p2.x,
        p2y: p2.y,
      });
    }

    return { pathD: pD, segments: segs };
  }, [data, maxVal, innerWidth, innerHeight, baselineY]);

  // Map every opening session onto the curve by its exact time of day
  const plottedDots = useMemo(() => {
    if (!sessions || sessions.length === 0) return [];
    const mapped = sessions
      .filter((s) => typeof s.timestamp === 'number' && Number.isFinite(s.timestamp))
      .map((s, idx) => {
        const d = new Date(s.timestamp);
        const fractionalHour = d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
        const x = getX(fractionalHour);
        const y = evaluateYOnCurve(x, segments, baselineY);
        return {
          key: s.id || `${s.timestamp}-${idx}`,
          timestamp: s.timestamp,
          resisted: s.resisted,
          x,
          y,
        };
      });

    // Draw grey-ish (not resisted) dots first, crisp white (resisted) dots on top
    return mapped.sort((a, b) => Number(a.resisted) - Number(b.resisted));
  }, [sessions, segments, baselineY, innerWidth]);

  const [selectedDotKey, setSelectedDotKey] = useState<string | null>(null);

  const selectedDot = useMemo(
    () => (selectedDotKey ? plottedDots.find((d) => d.key === selectedDotKey) ?? null : null),
    [plottedDots, selectedDotKey]
  );

  const handleChartPress = (e: GestureResponderEvent) => {
    if (plottedDots.length === 0) return;
    const { locationX, locationY } = e.nativeEvent;
    let nearestKey: string | null = null;
    let nearestDistSq = 24 * 24;

    for (const dot of plottedDots) {
      const dx = dot.x - locationX;
      const dy = dot.y - locationY;
      const distSq = dx * dx + dy * dy;
      if (distSq <= nearestDistSq) {
        nearestDistSq = distSq;
        nearestKey = dot.key;
      }
    }

    if (nearestKey && nearestKey !== selectedDotKey) {
      setSelectedDotKey(nearestKey);
    } else {
      setSelectedDotKey(null);
    }
  };

  return (
    <View style={styles.outerWrapper}>
      <Pressable
        onPress={handleChartPress}
        style={[styles.cardContainer, { width: cardWidth, height: cardHeight }]}
      >
        {/* Top-left Title + Top-right Apple-style Legend / Selected Pill */}
        <View style={styles.headerOverlay} pointerEvents="none">
          <Text style={styles.titleText}>{title}</Text>

          {selectedDot ? (
            <View style={styles.inspectPill}>
              <View
                style={[
                  styles.legendDot,
                  selectedDot.resisted ? styles.legendDotResisted : styles.legendDotOpened,
                ]}
              />
              <Text style={styles.inspectText}>
                {formatSessionTime(selectedDot.timestamp)} · {selectedDot.resisted ? 'Resisted' : 'Opened'}
              </Text>
            </View>
          ) : (
            <View style={styles.legendRow}>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, styles.legendDotResisted]} />
                <Text style={styles.legendTextResisted}>Resisted</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, styles.legendDotOpened]} />
                <Text style={styles.legendTextOpened}>Opened</Text>
              </View>
            </View>
          )}
        </View>

        {/* Chart SVG */}
        <Svg width={cardWidth} height={cardHeight} style={StyleSheet.absoluteFill}>
          {/* Horizontal X-Axis line (dashed) */}
          <Line
            x1={paddingLeft - 4}
            y1={baselineY}
            x2={verticalAxisX}
            y2={baselineY}
            stroke="rgba(242, 244, 248, 0.24)"
            strokeWidth="1"
            strokeDasharray="2, 2.5"
          />

          {/* Vertical Y-Axis line (dashed on the right) */}
          <Line
            x1={verticalAxisX}
            y1={paddingTop - 6}
            x2={verticalAxisX}
            y2={baselineY}
            stroke="rgba(242, 244, 248, 0.24)"
            strokeWidth="1"
            strokeDasharray="2, 2.5"
          />

          {/* Horizontal ticks on Y-axis */}
          {yTicks.map((tick, idx) => {
            const y = getY(tick.val);
            return (
              <Line
                key={`ytick-${idx}`}
                x1={verticalAxisX}
                y1={y}
                x2={verticalAxisX + 3.5}
                y2={y}
                stroke="rgba(242, 244, 248, 0.42)"
                strokeWidth="1"
              />
            );
          })}

          {/* Vertical ticks on X-axis */}
          {X_TICKS.map((t, idx) => {
            const x = getX(t.hour);
            return (
              <Line
                key={`xtick-${idx}`}
                x1={x}
                y1={baselineY}
                x2={x}
                y2={baselineY + 3.5}
                stroke="rgba(255, 255, 255, 0.5)"
                strokeWidth="1"
              />
            );
          })}

          {/* Selected dot vertical Apple-style indicator hairline */}
          {selectedDot && (
            <Line
              x1={selectedDot.x}
              y1={paddingTop - 4}
              x2={selectedDot.x}
              y2={baselineY}
              stroke="rgba(252, 251, 253, 0.26)"
              strokeWidth="1"
              strokeDasharray="2, 2"
            />
          )}

          {/* Curve Stroke */}
          {pathD ? (
            <Path
              d={pathD}
              fill="none"
              stroke="rgba(252, 251, 253, 0.88)"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : null}

          {/* Apple-style session dots along the curve */}
          <G>
            {plottedDots.map((dot) => {
              const isSelected = selectedDot?.key === dot.key;
              const radius = dot.resisted ? (isSelected ? 4.8 : 3.8) : (isSelected ? 4.4 : 3.4);
              const fill = dot.resisted ? '#FCFBFD' : '#78777C';
              return (
                <G key={dot.key}>
                  {isSelected && (
                    <Circle
                      cx={dot.x}
                      cy={dot.y}
                      r={radius + 3.2}
                      fill={dot.resisted ? 'rgba(252, 251, 253, 0.16)' : 'rgba(120, 119, 124, 0.22)'}
                    />
                  )}
                  <Circle
                    cx={dot.x}
                    cy={dot.y}
                    r={radius}
                    fill={fill}
                    stroke={CARD_BG}
                    strokeWidth={dot.resisted ? 1.8 : 1.6}
                  />
                </G>
              );
            })}
          </G>
        </Svg>

        {/* Right Y-Axis labels */}
        <View style={[styles.yAxisLabels, { left: verticalAxisX + 6, height: innerHeight, top: paddingTop }]}>
          {yTicks.map((tick, idx) => {
            const y = getY(tick.val);
            return (
              <Text
                key={`ylabel-${idx}`}
                style={[
                  styles.axisText,
                  { position: 'absolute', top: y - paddingTop - 6 },
                ]}
              >
                {tick.label}
              </Text>
            );
          })}
        </View>

        {/* Bottom X-Axis labels */}
        <View style={[styles.xAxisContainer, { top: baselineY + 6 }]}>
          {X_TICKS.map((t, idx) => {
            const x = getX(t.hour);
            return (
              <Text
                key={`xlabel-${idx}`}
                style={[
                  styles.axisText,
                  {
                    position: 'absolute',
                    left: Math.max(0, x - 16),
                    width: 32,
                    textAlign: 'center',
                  },
                ]}
              >
                {t.label}
              </Text>
            );
          })}
        </View>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  outerWrapper: {
    width: '100%',
    alignItems: 'center',
    marginBottom: 16,
  },
  cardContainer: {
    borderRadius: 22,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1,
    borderColor: 'rgba(242, 244, 248, 0.045)',
    backgroundColor: CARD_BG,
  },
  headerOverlay: {
    position: 'absolute',
    top: 16,
    left: 20,
    right: 18,
    zIndex: 10,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  titleText: {
    fontFamily: Design.fonts.medium,
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: '#FCFBFD',
    letterSpacing: -0.2,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 2,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  legendDotResisted: {
    backgroundColor: '#FCFBFD',
  },
  legendDotOpened: {
    backgroundColor: '#78777C',
  },
  legendTextResisted: {
    fontFamily: Design.fonts.medium,
    fontSize: 10,
    color: '#FCFBFD',
    letterSpacing: -0.1,
  },
  legendTextOpened: {
    fontFamily: Design.fonts.medium,
    fontSize: 10,
    color: '#A6A1A1',
    letterSpacing: -0.1,
  },
  inspectPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  inspectText: {
    fontFamily: Design.fonts.medium,
    fontSize: 10.5,
    color: '#FCFBFD',
    letterSpacing: -0.1,
    fontVariant: ['tabular-nums'],
  },
  yAxisLabels: {
    position: 'absolute',
    width: 36,
  },
  xAxisContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 18,
  },
  axisText: {
    fontFamily: Design.fonts.regular,
    fontSize: 8.5,
    color: '#A6A1A1',
    letterSpacing: -0.2,
    fontVariant: ['tabular-nums'],
  },
});
