import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppHeader } from '@/components/app-header';
import { CalorieRangeChart, MonthCalendar } from '@/components/charts';
import { Icon, type IconName } from '@/components/icon';
import { MACRO_META } from '@/components/nutrition';
import { PrimaryCta } from '@/components/onboarding';
import { BottomSheet } from '@/components/sheet';
import { Card, Screen, Text } from '@/components/ui';
import { Radius, Spacing, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { addDays, formatRange, fromDateKey, toDateKey, todayKey } from '@/lib/date';
import { goalsOn } from '@/lib/goals';
import { dayStatus, longestStreak, sumMacros } from '@/lib/stats';
import { useApp } from '@/store/app-store';

/** Longest range the chart shows at once, in days. */
const MAX_RANGE_DAYS = 92;
const PRESETS = [7, 30, 90] as const;
const MACROS = ['protein', 'carbs', 'fat', 'fiber'] as const;

const shiftKey = (key: string, days: number) => toDateKey(addDays(fromDateKey(key), days));
const daysBetween = (from: string, to: string) =>
  Math.round((fromDateKey(to).getTime() - fromDateKey(from).getTime()) / 86_400_000) + 1;
const shortDate = (key: string) =>
  fromDateKey(key).toLocaleDateString([], {
    day: 'numeric',
    month: 'short',
    ...(key.slice(0, 4) === todayKey().slice(0, 4) ? {} : { year: 'numeric' }),
  });

/** Pill-shaped segmented control for the range presets plus Custom. */
function RangeTabs({
  preset,
  customLabel,
  onPreset,
  onCustom,
}: {
  preset?: number;
  /** Shown on the Custom tab while a custom range is active. */
  customLabel: string;
  onPreset: (n: number) => void;
  onCustom: () => void;
}) {
  const theme = useTheme();
  const tab = (key: string, label: string, active: boolean, onPress: () => void, icon?: IconName) => (
    <Pressable
      key={key}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.tab, active && { backgroundColor: theme.card, shadowOpacity: 0.08 }]}>
      {icon && <Icon name={icon} size={14} color={active ? theme.text : theme.textSecondary} />}
      <Text variant="label" color={active ? 'text' : 'textSecondary'}>
        {label}
      </Text>
    </Pressable>
  );
  return (
    <View accessibilityRole="tablist" style={[styles.tabs, { backgroundColor: theme.cardMuted }]}>
      {PRESETS.map((n) => tab(String(n), `${n} days`, preset === n, () => onPreset(n)))}
      {tab('custom', preset === undefined ? customLabel : 'Custom', preset === undefined, onCustom, 'calendar')}
    </View>
  );
}

function InlineStat({
  icon,
  color,
  value,
  label,
}: {
  icon: IconName;
  color: ThemeColor;
  value: string;
  label: string;
}) {
  const theme = useTheme();
  return (
    <View style={styles.inlineStat} accessible accessibilityLabel={`${label}: ${value}`}>
      <View style={styles.inlineStatTop}>
        <Icon name={icon} size={16} color={theme[color]} />
        <Text variant="heading">{value}</Text>
      </View>
      <Text variant="caption" color="textSecondary">
        {label}
      </Text>
    </View>
  );
}

/** "From" / "To" tab inside the custom-range sheet. */
function DateTab({
  label,
  value,
  active,
  onPress,
}: {
  label: string;
  value: string;
  active: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={`${label}: ${shortDate(value)}`}
      onPress={onPress}
      style={[styles.dateTab, { backgroundColor: theme.cardMuted, borderColor: active ? theme.text : 'transparent' }]}>
      <Text variant="caption" color="textSecondary">
        {label}
      </Text>
      <Text variant="label">{shortDate(value)}</Text>
    </Pressable>
  );
}

export default function ProgressScreen() {
  const theme = useTheme();
  const { entries, settings, totalsByDate, loggedDays, streak } = useApp();
  const today = todayKey();
  const goalsFor = (d: string) => goalsOn(settings, d);

  const [from, setFrom] = useState(() => shiftKey(today, -6));
  const [to, setTo] = useState(today);
  const [selected, setSelected] = useState(today);
  // Custom-range sheet: a draft range and which end the calendar is editing.
  const [sheet, setSheet] = useState<{ from: string; to: string; editing: 'from' | 'to' } | null>(null);

  const rangeDays = daysBetween(from, to);
  const days = Array.from({ length: rangeDays }, (_, i) => shiftKey(from, i));
  const preset = to === today ? PRESETS.find((p) => p === rangeDays) : undefined;
  const applyPreset = (n: number) => {
    setTo(today);
    setFrom(shiftKey(today, -(n - 1)));
  };
  const day = selected >= from && selected <= to ? selected : to;

  // Range summary
  const loggedInRange = days.filter((d) => (totalsByDate.get(d)?.calories ?? 0) > 0);
  const n = Math.max(loggedInRange.length, 1);
  const avg = loggedInRange.length
    ? Math.round(loggedInRange.reduce((s, d) => s + (totalsByDate.get(d)?.calories ?? 0), 0) / n)
    : 0;
  const goalDays = days.filter((d) => dayStatus(totalsByDate.get(d), goalsFor(d)) === 'goal').length;
  const avgMacros = sumMacros(entries.filter((e) => loggedInRange.includes(e.date)));
  // Targets can change over time, so compare with the average of each logged day's own target.
  const avgGoals = loggedInRange.reduce(
    (t, d) => {
      const g = goalsFor(d);
      return {
        calories: t.calories + g.calories,
        protein: t.protein + g.protein,
        carbs: t.carbs + g.carbs,
        fat: t.fat + g.fat,
        fiber: t.fiber + g.fiber,
      };
    },
    { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 },
  );
  // With nothing logged, fall back to the range's latest target.
  const avgGoal = (k: keyof typeof avgGoals) => Math.round(loggedInRange.length ? avgGoals[k] / n : goalsFor(to)[k]);
  const targetChanged = new Set(days.map((d) => goalsFor(d).calories)).size > 1;
  const diff = avg - avgGoal('calories');

  // Custom sheet: picking From moves on to To; the range stays valid and at most MAX_RANGE_DAYS long.
  const pickInSheet = (key: string) => {
    if (!sheet) return;
    if (sheet.editing === 'from') {
      const maxTo = shiftKey(key, MAX_RANGE_DAYS - 1);
      const nextTo = sheet.to < key ? key : sheet.to > maxTo ? maxTo : sheet.to;
      setSheet({ from: key, to: nextTo, editing: 'to' });
    } else {
      setSheet({ ...sheet, to: key });
    }
  };
  const sheetMin = sheet?.editing === 'to' ? sheet.from : undefined;
  const sheetMaxRaw = sheet?.editing === 'to' ? shiftKey(sheet.from, MAX_RANGE_DAYS - 1) : today;
  const sheetMax = sheetMaxRaw < today ? sheetMaxRaw : today;

  return (
    <Screen>
      <AppHeader />
      <Text variant="title">Progress</Text>

      <RangeTabs
        preset={preset}
        customLabel={formatRange(from, to)}
        onPreset={applyPreset}
        onCustom={() => setSheet({ from, to, editing: 'from' })}
      />

      {/* Summary */}
      <Card>
        <View style={{ gap: 2 }}>
          <Text variant="caption" color="textSecondary">
            Average per logged day
          </Text>
          <View style={styles.avgRow}>
            <Text style={[styles.avgValue, { color: theme.text }]}>{avg || '–'}</Text>
            <Text variant="label" color="textSecondary">
              kcal
            </Text>
          </View>
          <Text variant="caption" color={avg && diff > avgGoal('calories') * 0.1 ? 'danger' : 'textSecondary'}>
            {avg
              ? `${Math.abs(diff)} kcal ${diff > 0 ? 'over' : 'under'} your ${targetChanged ? 'average ' : ''}${avgGoal('calories')} goal · ${loggedInRange.length} of ${rangeDays} days logged`
              : 'Nothing logged in this range yet'}
          </Text>
        </View>
        <View style={[styles.divider, { backgroundColor: theme.border }]} />
        <View style={styles.inlineStats}>
          <InlineStat icon="flame" color="calories" value={`${streak}`} label="Day streak" />
          <View style={[styles.vDivider, { backgroundColor: theme.border }]} />
          <InlineStat icon="trophy" color="carbs" value={`${longestStreak(loggedDays)}`} label="Best streak" />
          <View style={[styles.vDivider, { backgroundColor: theme.border }]} />
          <InlineStat icon="target" color="success" value={`${goalDays}/${rangeDays}`} label="Goal days" />
        </View>
      </Card>

      {/* Chart */}
      <Card>
        <View style={styles.cardHeader}>
          <Text variant="heading">Daily calories</Text>
          <Text variant="caption" color="textSecondary">
            Tap or drag to pick a day
          </Text>
        </View>
        <CalorieRangeChart
          days={days}
          totalsByDate={totalsByDate}
          goalsFor={goalsFor}
          selected={day}
          onSelect={setSelected}
        />
      </Card>

      {/* Average macros vs targets */}
      {loggedInRange.length > 0 && (
        <Card>
          <View style={styles.cardHeader}>
            <Text variant="heading">Average macros</Text>
            <Text variant="caption" color="textSecondary">
              per logged day
            </Text>
          </View>
          <View style={{ gap: Spacing.three }}>
            {MACROS.map((m) => {
              const value = Math.round(avgMacros[m] / n);
              const target = avgGoal(m);
              return (
                <View
                  key={m}
                  style={{ gap: 6 }}
                  accessible
                  accessibilityLabel={`${MACRO_META[m].label}: ${value} of ${target} grams`}>
                  <View style={styles.macroTop}>
                    <Text style={styles.macroEmoji}>{MACRO_META[m].emoji}</Text>
                    <Text variant="label" style={{ flex: 1 }}>
                      {MACRO_META[m].label}
                    </Text>
                    <Text variant="label">
                      {value}
                      <Text variant="caption" color="textSecondary">
                        {' '}
                        / {target} g
                      </Text>
                    </Text>
                  </View>
                  <View style={[styles.bar, { backgroundColor: theme.track }]}>
                    <View
                      style={[
                        styles.barFill,
                        { width: `${Math.min(value / Math.max(target, 1), 1) * 100}%`, backgroundColor: theme[m] },
                      ]}
                    />
                  </View>
                </View>
              );
            })}
          </View>
        </Card>
      )}

      {/* Custom range */}
      <BottomSheet visible={!!sheet} onClose={() => setSheet(null)} title="Choose dates">
        {sheet && (
          <View style={styles.sheetBody}>
            <View style={styles.dateTabs}>
              <DateTab
                label="From"
                value={sheet.from}
                active={sheet.editing === 'from'}
                onPress={() => setSheet({ ...sheet, editing: 'from' })}
              />
              <Icon name="right" size={16} color={theme.textSecondary} />
              <DateTab
                label="To"
                value={sheet.to}
                active={sheet.editing === 'to'}
                onPress={() => setSheet({ ...sheet, editing: 'to' })}
              />
            </View>
            <MonthCalendar
              key={sheet.editing}
              totalsByDate={totalsByDate}
              goalsFor={goalsFor}
              selected={sheet.editing === 'from' ? sheet.from : sheet.to}
              onSelect={pickInSheet}
              minKey={sheetMin}
              maxKey={sheetMax}
              rangeStart={sheet.from}
              rangeEnd={sheet.to}
            />
            <PrimaryCta
              title={`Show ${daysBetween(sheet.from, sheet.to)} days`}
              icon="check"
              onPress={() => {
                setFrom(sheet.from);
                setTo(sheet.to);
                setSheet(null);
              }}
            />
          </View>
        )}
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  rangeLabel: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
  tabs: { flexDirection: 'row', padding: 4, borderRadius: Radius.pill, gap: 2 },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: Spacing.two,
    borderRadius: Radius.pill,
    shadowColor: '#000',
    shadowOpacity: 0,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
  },
  avgRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  avgValue: { fontSize: 40, lineHeight: 46, fontWeight: '800', letterSpacing: -1 },
  divider: { height: StyleSheet.hairlineWidth },
  inlineStats: { flexDirection: 'row', alignItems: 'center' },
  inlineStat: { flex: 1, alignItems: 'center', gap: 2 },
  inlineStatTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  vDivider: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch' },
  cardHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: Spacing.two },
  macroTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  macroEmoji: { fontSize: 15, lineHeight: 20 },
  bar: { height: 8, borderRadius: 4, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 4 },
  sheetBody: { paddingHorizontal: Spacing.three, gap: Spacing.three },
  dateTabs: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  dateTab: {
    flex: 1,
    gap: 2,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.md,
    borderWidth: 1.5,
  },
});
