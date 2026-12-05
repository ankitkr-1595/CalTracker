import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from './icon';
import { ProgressRing } from './progress-ring';
import { IconButton, Text } from './ui';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { FoodEntry, MacroKey } from '@/lib/types';

export const MACRO_META: Record<Exclude<MacroKey, 'calories'>, { label: string; emoji: string }> = {
  protein: { label: 'Protein', emoji: '🥩' },
  carbs: { label: 'Carbs', emoji: '🌾' },
  fat: { label: 'Fat', emoji: '🥑' },
  fiber: { label: 'Fiber', emoji: '🥦' },
};

export function MacroCard({
  macro,
  value,
  goal,
}: {
  macro: Exclude<MacroKey, 'calories'>;
  value: number;
  goal: number;
}) {
  const theme = useTheme();
  const eaten = Math.round(value);
  const target = Math.round(goal);
  const left = target - eaten;
  const { label, emoji } = MACRO_META[macro];
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${eaten} of ${target} grams, ${Math.abs(left)} grams ${left >= 0 ? 'left' : 'over'}`}
      style={[styles.macroCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <ProgressRing progress={value / goal} size={52} stroke={6} color={theme[macro]} trackColor={theme.track}>
        <Text style={{ fontSize: 18 }}>{emoji}</Text>
      </ProgressRing>
      {/* Consumed / target */}
      <Text numberOfLines={1} adjustsFontSizeToFit>
        <Text variant="number" style={{ fontSize: 17 }}>
          {eaten}
        </Text>
        <Text variant="caption" color="textSecondary" style={{ fontWeight: '600' }}>
          /{target}g
        </Text>
      </Text>
      <Text variant="caption" numberOfLines={1} style={{ fontWeight: '600' }}>
        {label}
      </Text>
      <Text
        variant="caption"
        color={left >= 0 ? 'textSecondary' : 'text'}
        numberOfLines={1}
        style={{ fontSize: 11, fontWeight: left >= 0 ? '500' : '700' }}>
        {Math.abs(left)}g {left >= 0 ? 'left' : 'over'}
      </Text>
    </View>
  );
}

export function MacroPills({
  protein,
  carbs,
  fat,
  fiber,
}: {
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
}) {
  const theme = useTheme();
  return (
    <View style={styles.pills}>
      {(
        [
          ['protein', protein],
          ['carbs', carbs],
          ['fat', fat],
          ['fiber', fiber],
        ] as const
      ).map(([key, v]) => (
        <View key={key} style={styles.pill}>
          <View style={[styles.dot, { backgroundColor: theme[key] }]} />
          <Text variant="caption" color="textSecondary">
            {Math.round(v)}g {MACRO_META[key].label.toLowerCase()}
          </Text>
        </View>
      ))}
    </View>
  );
}

export function MealRow({
  entry,
  onPress,
  onDelete,
  showMealType = true,
}: {
  entry: FoodEntry;
  onPress?: () => void;
  /** Shows a bin button that deletes the meal. */
  onDelete?: () => void;
  /** Hide when the row already sits under a meal-type heading. */
  showMealType?: boolean;
}) {
  const theme = useTheme();
  const time = new Date(entry.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  // The card holds the tappable row and the "more" button side by side (buttons can't nest on web).
  return (
    <View style={[styles.row, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${entry.name}, ${Math.round(entry.calories)} kcal`}
        style={({ pressed }) => [styles.rowMain, { opacity: pressed ? 0.7 : 1 }]}>
        {entry.imageUri ? (
          <Image source={{ uri: entry.imageUri }} style={styles.thumb} contentFit="cover" />
        ) : (
          <View
            style={[
              styles.thumb,
              { backgroundColor: theme.cardMuted, alignItems: 'center', justifyContent: 'center' },
            ]}>
            <Icon name="food" color={theme.textSecondary} />
          </View>
        )}
        <View style={{ flex: 1, gap: 2 }}>
          <View style={styles.rowTop}>
            <Text variant="label" numberOfLines={1} style={{ flex: 1 }}>
              {entry.name}
            </Text>
            <Text variant="caption" color="textSecondary">
              {time}
            </Text>
          </View>
          <View style={styles.kcal}>
            <Icon name="flame" size={14} color={theme.calories} />
            <Text variant="label">{Math.round(entry.calories)} kcal</Text>
            {showMealType && (
              <Text variant="caption" color="textSecondary" style={{ textTransform: 'capitalize' }}>
                · {entry.mealType}
              </Text>
            )}
            {entry.grams ? (
              <Text variant="caption" color="textSecondary">
                · {entry.grams} g
              </Text>
            ) : null}
          </View>
          <MacroPills protein={entry.protein} carbs={entry.carbs} fat={entry.fat} fiber={entry.fiber} />
        </View>
      </Pressable>
      {onDelete && (
        <IconButton
          icon="trash"
          label={`Delete ${entry.name}`}
          color={theme.textSecondary}
          size={34}
          background="transparent"
          onPress={onDelete}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  macroCard: {
    flex: 1,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    minWidth: 0,
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.one,
    gap: Spacing.one,
    alignItems: 'center',
  },
  pills: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.three },
  pill: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  dot: { width: 8, height: 8, borderRadius: 4 },
  row: {
    flexDirection: 'row',
    gap: Spacing.three,
    padding: Spacing.two,
    paddingRight: Spacing.three,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
  },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  thumb: { width: 72, height: 72, borderRadius: Radius.sm },
  kcal: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
});
