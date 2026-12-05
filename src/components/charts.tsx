import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Line, Rect } from 'react-native-svg';

import { Icon } from './icon';
import { Text } from './ui';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { addDays, fromDateKey, lastNDays, toDateKey, todayKey } from '@/lib/date';
import { dayStatus, type DayStatus } from '@/lib/stats';
import type { Macros } from '@/lib/types';

function useStatusColor() {
  const theme = useTheme();
  return (status: DayStatus) =>
    ({ empty: theme.track, logged: theme.calories, goal: theme.success, over: theme.danger })[status];
}

/** Seven-day strip shown on Home: each day's ring fills with its status color. */
export function WeekStrip({
  totalsByDate,
  goalsFor,
  selected,
  onSelect,
  endKey,
}: {
  totalsByDate: Map<string, Macros>;
  /** Targets that applied on a given day. */
  goalsFor: (day: string) => Macros;
  /** Last day shown (`YYYY-MM-DD`); defaults to today. */
  endKey?: string;
  /** Highlighted day; defaults to today. */
  selected?: string;
  onSelect?: (key: string) => void;
}) {
  const theme = useTheme();
  const colorFor = useStatusColor();
  const today = todayKey();
  const active = selected ?? today;
  return (
    <View style={styles.week}>
      {lastNDays(7, endKey ? fromDateKey(endKey) : new Date()).map((key) => {
        const status = dayStatus(totalsByDate.get(key), goalsFor(key));
        const isToday = key === today;
        const isActive = key === active;
        return (
          <Pressable
            key={key}
            disabled={!onSelect}
            onPress={() => onSelect?.(key)}
            accessibilityRole="button"
            accessibilityState={{ selected: isActive }}
            accessibilityLabel={fromDateKey(key).toLocaleDateString([], {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
            })}
            style={({ pressed }) => [styles.weekDay, { opacity: pressed ? 0.6 : 1 }]}>
            <Text
              variant="caption"
              color={isToday || isActive ? 'text' : 'textSecondary'}
              style={isToday ? { fontWeight: '800' } : undefined}>
              {fromDateKey(key).toLocaleDateString([], { weekday: 'narrow' })}
            </Text>
            <View
              style={[
                styles.weekCircle,
                {
                  borderColor: status === 'empty' ? theme.border : colorFor(status),
                  borderStyle: status === 'empty' ? 'dashed' : 'solid',
                  backgroundColor: isActive ? theme.primary : 'transparent',
                },
              ]}>
              <Text variant="label" style={{ color: isActive ? theme.onPrimary : theme.text }}>
                {fromDateKey(key).getDate()}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Rounds an axis maximum up to a tidy step so the tick labels read well. */
function niceStep(max: number) {
  if (max <= 1500) return 500;
  if (max <= 4000) return 1000;
  return 2000;
}

const Y_AXIS_WIDTH = 30;
const PLOT_HEIGHT = 160;

/**
 * Calories per day as vertical bars: dates along the bottom (X axis),
 * calories up the side (Y axis), with a labelled goal line. Every day fits
 * the width; tap or drag across the bars to read a day.
 */
export function CalorieRangeChart({
  days,
  totalsByDate,
  goalsFor,
  selected,
  onSelect,
}: {
  days: string[];
  totalsByDate: Map<string, Macros>;
  /** Targets that applied on a given day; the goal line steps where they change. */
  goalsFor: (day: string) => Macros;
  /** Highlighted day; tap or drag across the chart to choose another. */
  selected?: string;
  onSelect?: (key: string) => void;
}) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const plotLeft = useRef(0);
  const values = days.map((d) => Math.round(totalsByDate.get(d)?.calories ?? 0));
  const dayGoals = days.map((d) => goalsFor(d).calories);
  // Runs of days sharing one calorie target, drawn as steps of the goal line.
  const runs: { start: number; end: number; kcal: number }[] = [];
  dayGoals.forEach((kcal, i) => {
    const last = runs[runs.length - 1];
    if (last && last.kcal === kcal) last.end = i;
    else runs.push({ start: i, end: i, kcal });
  });
  const top = Math.max(...dayGoals.map((g) => g * 1.15), ...values);
  const step = niceStep(top);
  const max = Math.ceil(top / step) * step;
  const ticks = Array.from({ length: max / step + 1 }, (_, i) => i * step);
  const plotWidth = Math.max(width - Y_AXIS_WIDTH, 0);
  const slot = plotWidth / Math.max(days.length, 1);
  const barWidth = Math.max(Math.min(slot * 0.6, 26), 2);
  const y = (v: number) => PLOT_HEIGHT - (v / max) * PLOT_HEIGHT;
  const fmtTick = (v: number) => (v >= 1000 ? `${v / 1000}k` : String(v));
  const selIndex = selected ? days.indexOf(selected) : -1;

  // At most ~5 date labels, spread evenly and always including the last day.
  const labelCount = Math.min(days.length, days.length <= 7 ? 7 : 5);
  const labelIdx = new Set(
    Array.from({ length: labelCount }, (_, i) => Math.round((i * (days.length - 1)) / Math.max(labelCount - 1, 1))),
  );
  const label = (d: string) =>
    days.length <= 7
      ? fromDateKey(d).toLocaleDateString([], { weekday: 'short' })
      : fromDateKey(d).toLocaleDateString([], { day: 'numeric', month: 'short' });

  const pick = (x: number) => {
    if (!onSelect || slot <= 0) return;
    const i = Math.min(Math.max(Math.floor(x / slot), 0), days.length - 1);
    if (days[i] !== selected) onSelect(days[i]);
  };
  const step1 = (delta: number) => {
    if (!onSelect) return;
    const i = Math.min(Math.max((selIndex < 0 ? days.length - 1 : selIndex) + delta, 0), days.length - 1);
    onSelect(days[i]);
  };

  const sel = selIndex >= 0 ? values[selIndex] : 0;
  const selGoal = selIndex >= 0 ? dayGoals[selIndex] : 0;
  const selDiff = sel - selGoal;
  const isOver = (v: number, goal: number) => v > goal * 1.1;
  const fmtDate = (d: string) => fromDateKey(d).toLocaleDateString([], { day: 'numeric', month: 'short' });

  return (
    <View onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)} style={{ gap: Spacing.three }}>
      {/* Readout for the selected day */}
      {selIndex >= 0 && (
        <View style={styles.readout}>
          <View style={{ flex: 1 }}>
            <Text variant="caption" color="textSecondary">
              {fromDateKey(days[selIndex]).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' })}
            </Text>
            <View style={styles.readoutValue}>
              <Text variant="number" style={{ fontSize: 26, lineHeight: 30 }}>
                {sel || '–'}
              </Text>
              {sel > 0 && (
                <Text variant="label" color="textSecondary">
                  kcal
                </Text>
              )}
            </View>
          </View>
          <View style={[styles.readoutBadge, { backgroundColor: theme.cardMuted }]}>
            <Text variant="caption" color={sel === 0 ? 'textSecondary' : isOver(sel, selGoal) ? 'danger' : 'text'}>
              {sel === 0 ? `Goal ${selGoal}` : `${Math.abs(selDiff)} ${selDiff > 0 ? 'over' : 'under'} ${selGoal} goal`}
            </Text>
          </View>
        </View>
      )}

      {width > 0 && (
        <View>
          <View style={{ flexDirection: 'row' }}>
            {/* Y axis: calories */}
            <View style={{ width: Y_AXIS_WIDTH, height: PLOT_HEIGHT }}>
              {ticks.map((t) => (
                <Text key={t} variant="caption" color="textSecondary" style={[styles.yLabel, { top: y(t) - 8 }]}>
                  {fmtTick(t)}
                </Text>
              ))}
            </View>

            {/* Plot: one touch surface, tap or drag to pick a day */}
            <View
              accessible={!!onSelect}
              accessibilityRole="adjustable"
              accessibilityLabel="Daily calories chart"
              accessibilityValue={
                selIndex >= 0
                  ? {
                      text: `${label(days[selIndex])}: ${sel ? `${sel} kcal` : 'nothing logged'}, goal ${selGoal}`,
                    }
                  : undefined
              }
              accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
              onAccessibilityAction={(e) => step1(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
              onStartShouldSetResponder={() => !!onSelect}
              // locationX is only reliable on the first touch, so remember where the plot starts on the page.
              onResponderGrant={(e) => {
                plotLeft.current = e.nativeEvent.pageX - e.nativeEvent.locationX;
                pick(e.nativeEvent.locationX);
              }}
              onResponderMove={(e) => pick(e.nativeEvent.pageX - plotLeft.current)}
              onResponderTerminationRequest={() => true}
              style={{ width: plotWidth, height: PLOT_HEIGHT }}>
              <Svg width={plotWidth} height={PLOT_HEIGHT} pointerEvents="none">
                {ticks.map((t) => (
                  <Line key={t} x1={0} x2={plotWidth} y1={y(t)} y2={y(t)} stroke={theme.track} strokeWidth={1} />
                ))}
                {values.map((v, i) => {
                  const h = v > 0 ? Math.max(PLOT_HEIGHT - y(v), 3) : 2;
                  const active = i === selIndex;
                  return (
                    <Rect
                      key={days[i]}
                      x={i * slot + (slot - barWidth) / 2}
                      y={PLOT_HEIGHT - h}
                      width={barWidth}
                      height={h}
                      rx={Math.min(4, barWidth / 2)}
                      fill={v <= 0 ? theme.border : isOver(v, dayGoals[i]) ? theme.danger : theme.calories}
                      opacity={v > 0 && selIndex >= 0 && !active ? 0.35 : 1}
                    />
                  );
                })}
                {/* Goal line: one step per target period, joined where the target changed */}
                {runs.map((r, k) => {
                  const x1 = r.start * slot;
                  const x2 = (r.end + 1) * slot;
                  const prev = runs[k - 1];
                  return (
                    <G key={r.start}>
                      {prev && (
                        <Line
                          x1={x1}
                          x2={x1}
                          y1={y(prev.kcal)}
                          y2={y(r.kcal)}
                          stroke={theme.text}
                          strokeDasharray="3 3"
                          strokeWidth={1.25}
                        />
                      )}
                      <Line
                        x1={x1}
                        x2={x2}
                        y1={y(r.kcal)}
                        y2={y(r.kcal)}
                        stroke={theme.text}
                        strokeDasharray="3 4"
                        strokeWidth={1.5}
                      />
                      {prev && <Circle cx={x1} cy={y(r.kcal)} r={3.5} fill={theme.text} />}
                    </G>
                  );
                })}
              </Svg>
              {/* Goal labels: the current target at the right end, earlier targets at the start of their step */}
              {runs.map((r, k) => {
                const isLast = k === runs.length - 1;
                const runWidth = (r.end - r.start + 1) * slot;
                if (!isLast && runWidth < 44) return null;
                return (
                  <Text
                    key={r.start}
                    pointerEvents="none"
                    variant="caption"
                    numberOfLines={1}
                    color={isLast ? 'text' : 'textSecondary'}
                    style={[
                      styles.goalTag,
                      { top: y(r.kcal) - 18, backgroundColor: theme.card },
                      isLast ? { right: 0, textAlign: 'right' } : { left: r.start * slot + 2 },
                    ]}>
                    {isLast ? `Goal ${r.kcal}` : r.kcal}
                  </Text>
                );
              })}
            </View>
          </View>

          {/* X axis: dates */}
          <View style={{ marginLeft: Y_AXIS_WIDTH, height: 18, marginTop: 6 }}>
            {days.map((d, i) =>
              labelIdx.has(i) ? (
                <Text
                  key={d}
                  variant="caption"
                  numberOfLines={1}
                  color={i === selIndex ? 'text' : 'textSecondary'}
                  style={[
                    styles.xLabel,
                    {
                      left: Math.min(Math.max(i * slot + slot / 2 - 28, -4), plotWidth - 52),
                      fontWeight: i === selIndex ? '700' : '400',
                    },
                  ]}>
                  {label(d)}
                </Text>
              ) : null,
            )}
          </View>
        </View>
      )}

      {/* Where the target changed inside this range */}
      {runs.length > 1 && (
        <View style={styles.changes}>
          {runs
            .slice(1)
            .slice(-3)
            .map((r) => {
              const prev = runs[runs.indexOf(r) - 1];
              return (
                <View key={r.start} style={styles.changeRow}>
                  <View style={[styles.changeDot, { backgroundColor: theme.text }]} />
                  <Text variant="caption" color="textSecondary" style={{ flex: 1 }}>
                    Target changed on {fmtDate(days[r.start])}:{' '}
                    <Text variant="caption" style={{ fontWeight: '700' }}>
                      {prev.kcal} → {r.kcal} kcal
                    </Text>
                  </Text>
                </View>
              );
            })}
        </View>
      )}
    </View>
  );
}

/** Month grid; each logged day gets a status dot. */
export function MonthCalendar({
  totalsByDate,
  goalsFor,
  selected,
  onSelect,
  minKey,
  maxKey,
  rangeStart,
  rangeEnd,
}: {
  totalsByDate: Map<string, Macros>;
  /** Targets that applied on a given day. */
  goalsFor: (day: string) => Macros;
  selected: string;
  onSelect: (key: string) => void;
  /** Days outside these bounds can't be picked; the latest is never after today. */
  minKey?: string;
  maxKey?: string;
  /** Days in this range get a soft highlight. */
  rangeStart?: string;
  rangeEnd?: string;
}) {
  const theme = useTheme();
  const colorFor = useStatusColor();
  const [month, setMonth] = useState(() => {
    const d = fromDateKey(selected);
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const today = todayKey();
  const latest = maxKey && maxKey < today ? maxKey : today;
  const startOffset = month.getDay();
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells: (string | null)[] = [
    ...Array<null>(startOffset).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => toDateKey(addDays(month, i))),
  ];
  while (cells.length % 7 !== 0) cells.push(null);
  const isCurrentMonth = toDateKey(month).slice(0, 7) >= today.slice(0, 7);

  return (
    <View style={{ gap: Spacing.two }}>
      <View style={styles.calHeader}>
        <Pressable
          accessibilityLabel="Previous month"
          hitSlop={10}
          onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>
          <Icon name="left" color={theme.text} />
        </Pressable>
        <Text variant="heading">{month.toLocaleDateString([], { month: 'long', year: 'numeric' })}</Text>
        <Pressable
          accessibilityLabel="Next month"
          hitSlop={10}
          disabled={isCurrentMonth}
          onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>
          <Icon name="right" color={isCurrentMonth ? theme.border : theme.text} />
        </Pressable>
      </View>
      <View style={styles.calRow}>
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
          <Text key={i} variant="caption" color="textSecondary" style={styles.calCell}>
            {d}
          </Text>
        ))}
      </View>
      <View style={styles.calGrid}>
        {cells.map((key, i) => {
          if (!key) return <View key={`pad-${i}`} style={styles.calCell} />;
          const status = dayStatus(totalsByDate.get(key), goalsFor(key));
          const isSelected = key === selected;
          const isFuture = key > latest || (!!minKey && key < minKey);
          const inRange = !!rangeStart && !!rangeEnd && key >= rangeStart && key <= rangeEnd;
          return (
            <Pressable
              key={key}
              disabled={isFuture}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected, disabled: isFuture }}
              accessibilityLabel={fromDateKey(key).toLocaleDateString([], {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
              })}
              onPress={() => onSelect(key)}
              style={[
                styles.calCell,
                styles.calDay,
                inRange && { backgroundColor: theme.cardMuted },
                isSelected && { backgroundColor: theme.primary },
              ]}>
              <Text
                variant="label"
                style={{ color: isSelected ? theme.onPrimary : isFuture ? theme.border : theme.text }}>
                {fromDateKey(key).getDate()}
              </Text>
              <View
                style={[styles.calDot, { backgroundColor: status === 'empty' ? 'transparent' : colorFor(status) }]}
              />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  changes: { gap: 6 },
  changeRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  changeDot: { width: 7, height: 7, borderRadius: 4 },
  readout: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  readoutValue: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  readoutBadge: { paddingHorizontal: Spacing.two + 2, paddingVertical: 6, borderRadius: Radius.pill },
  goalTag: { position: 'absolute', paddingHorizontal: 4, borderRadius: 4, fontWeight: '700', fontSize: 11 },
  xLabel: { position: 'absolute', width: 56, textAlign: 'center' },
  yLabel: { position: 'absolute', left: 0, width: Y_AXIS_WIDTH - 6, textAlign: 'right' },
  week: { flexDirection: 'row', justifyContent: 'space-between' },
  weekDay: { alignItems: 'center', gap: Spacing.one },
  weekCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  axis: { flexDirection: 'row', marginTop: Spacing.one },
  calHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  calRow: { flexDirection: 'row' },
  calGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calCell: { width: `${100 / 7}%`, alignItems: 'center', textAlign: 'center' },
  calDay: { paddingVertical: Spacing.two, borderRadius: Radius.sm, gap: 3 },
  calDot: { width: 6, height: 6, borderRadius: 3 },
});
