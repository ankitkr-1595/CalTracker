import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppHeader } from '@/components/app-header';
import { WeekStrip } from '@/components/charts';
import { Icon } from '@/components/icon';
import { MealSections } from '@/components/meal-sections';
import { MacroCard } from '@/components/nutrition';
import { ProgressRing } from '@/components/progress-ring';
import { Card, IconButton, Screen, SectionHeader, Text } from '@/components/ui';
import { UndoToast } from '@/components/undo-toast';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { addDays, formatDayLabel, formatRange, fromDateKey, toDateKey, todayKey } from '@/lib/date';
import { goalsOn } from '@/lib/goals';
import { deleteImage } from '@/lib/images';
import { ZERO } from '@/lib/stats';
import type { FoodEntry } from '@/lib/types';
import { useApp } from '@/store/app-store';

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

export default function HomeScreen() {
  const theme = useTheme();
  const { entries, settings, totalsByDate, streak, deleteEntry, restoreEntry } = useApp();
  // The last deleted meal, undoable for a few seconds.
  const [deleted, setDeleted] = useState<FoodEntry | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // The deleted meal still awaiting undo; its photo is kept on disk until undo expires.
  const pending = useRef<FoodEntry | null>(null);
  const finalizeDelete = () => {
    if (undoTimer.current) clearTimeout(undoTimer.current);
    undoTimer.current = null;
    deleteImage(pending.current?.imageUri);
    pending.current = null;
  };
  useEffect(() => finalizeDelete, []);

  const removeMeal = async (entry: FoodEntry) => {
    finalizeDelete();
    await deleteEntry(entry.id, { keepImage: true });
    pending.current = entry;
    setDeleted(entry);
    undoTimer.current = setTimeout(() => {
      finalizeDelete();
      setDeleted(null);
    }, 6000);
  };

  const undoDelete = async () => {
    const entry = pending.current;
    if (undoTimer.current) clearTimeout(undoTimer.current);
    undoTimer.current = null;
    pending.current = null;
    setDeleted(null);
    if (entry) await restoreEntry(entry);
  };
  const today = todayKey();
  // The day being viewed; tap a day in the week strip to view or log an earlier day.
  const [selected, setSelected] = useState(today);
  // Last day of the 7-day window in the strip; page back a week at a time.
  const [weekEnd, setWeekEnd] = useState(today);
  const day = selected <= today ? selected : today;
  const windowEnd = weekEnd <= today ? weekEnd : today;
  const windowStart = toDateKey(addDays(fromDateKey(windowEnd), -6));
  const shift = (key: string, days: number) => toDateKey(addDays(fromDateKey(key), days));

  const changeWeek = (days: number) => {
    const nextEnd = shift(windowEnd, days);
    const end = nextEnd > today ? today : nextEnd;
    // Keep the same weekday selected in the new week, never past today.
    const nextDay = shift(day, days);
    setWeekEnd(end);
    setSelected(nextDay > end ? end : nextDay);
  };

  const backToToday = () => {
    setWeekEnd(today);
    setSelected(today);
  };
  const isToday = day === today;
  const dayLabel = formatDayLabel(day);
  const totals = totalsByDate.get(day) ?? ZERO;
  // Past days are measured against the targets they had.
  const goals = goalsOn(settings, day);
  const todaysMeals = entries.filter((e) => e.date === day);
  const remaining = Math.round(goals.calories - totals.calories);

  return (
    <View style={{ flex: 1 }}>
      <Screen>
        <AppHeader />
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text variant="caption" color="textSecondary">
              {new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}
            </Text>
            <Text variant="title">{greeting()}</Text>
          </View>
          <View style={[styles.streak, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Icon name="flame" size={18} color={streak > 0 ? theme.calories : theme.textSecondary} />
            <Text variant="heading">{streak}</Text>
          </View>
        </View>

        <View style={styles.weekNav}>
          <IconButton icon="left" size={32} label="Previous week" onPress={() => changeWeek(-7)} />
          <Text variant="label" style={styles.weekRange}>
            {windowEnd === today ? 'Last 7 days' : formatRange(windowStart, windowEnd)}
          </Text>
          <IconButton
            icon="right"
            size={32}
            label="Next week"
            disabled={windowEnd >= today}
            onPress={() => changeWeek(7)}
          />
        </View>
        <WeekStrip
          totalsByDate={totalsByDate}
          goalsFor={(d) => goalsOn(settings, d)}
          endKey={windowEnd}
          selected={day}
          onSelect={setSelected}
        />
        {!isToday && (
          <View style={[styles.viewing, { backgroundColor: theme.cardMuted }]}>
            <Icon name="calendar" size={16} color={theme.textSecondary} />
            <Text variant="label" style={{ flex: 1 }}>
              Viewing {dayLabel}
            </Text>
            <Text variant="label" color="textSecondary" onPress={backToToday}>
              Back to today
            </Text>
          </View>
        )}

        <Card style={styles.calorieCard}>
          <View style={{ flex: 1, gap: Spacing.one }}>
            <Text variant="hero">{Math.abs(remaining)}</Text>
            <Text color="textSecondary">{remaining >= 0 ? 'Calories left' : 'Calories over'}</Text>
            <Text variant="caption" color="textSecondary" style={{ marginTop: Spacing.two }}>
              {Math.round(totals.calories)} eaten · {goals.calories} goal
            </Text>
          </View>
          <ProgressRing
            progress={totals.calories / goals.calories}
            size={124}
            stroke={12}
            color={remaining >= 0 ? theme.calories : theme.danger}
            trackColor={theme.track}>
            <Icon name="flame" size={34} color={remaining >= 0 ? theme.calories : theme.danger} />
          </ProgressRing>
        </Card>

        <View style={styles.macros}>
          <MacroCard macro="protein" value={totals.protein} goal={goals.protein} />
          <MacroCard macro="carbs" value={totals.carbs} goal={goals.carbs} />
          <MacroCard macro="fat" value={totals.fat} goal={goals.fat} />
          <MacroCard macro="fiber" value={totals.fiber} goal={goals.fiber} />
        </View>

        <SectionHeader
          title={isToday ? "Today's meals" : `Meals · ${dayLabel}`}
          action={
            todaysMeals.length > 0 ? (
              <Text variant="label" color="textSecondary">
                {todaysMeals.length} logged
              </Text>
            ) : undefined
          }
        />
        <MealSections
          entries={todaysMeals}
          onOpen={(entry) => router.push(`/review?id=${entry.id}`)}
          onDelete={removeMeal}
          onScan={(meal) => router.push(`/capture?date=${day}&meal=${meal}`)}
          onAdd={(meal) => router.push(`/review?manual=1&date=${day}&meal=${meal}`)}
        />
      </Screen>

      {deleted && <UndoToast key={deleted.id} message={`Deleted ${deleted.name}`} onUndo={undoDelete} />}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  streak: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  calorieCard: { flexDirection: 'row', alignItems: 'center', paddingVertical: Spacing.four },
  macros: { flexDirection: 'row', gap: Spacing.two },
  weekNav: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, marginBottom: -Spacing.two },
  weekRange: { flex: 1, textAlign: 'center' },
  viewing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.md,
  },
});
