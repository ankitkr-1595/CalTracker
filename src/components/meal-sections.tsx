import { StyleSheet, View } from 'react-native';

import { MealRow } from './nutrition';
import { IconButton, Text } from './ui';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { MEAL_TYPES, type FoodEntry, type MealType } from '@/lib/types';

export const MEAL_META: Record<MealType, { label: string; emoji: string }> = {
  breakfast: { label: 'Breakfast', emoji: '🍳' },
  lunch: { label: 'Lunch', emoji: '🥗' },
  dinner: { label: 'Dinner', emoji: '🍽️' },
  snack: { label: 'Snacks', emoji: '🍎' },
};

/**
 * A day's meals grouped into Breakfast, Lunch, Dinner and Snacks, each with
 * its calorie subtotal and quick ways to add to it.
 */
export function MealSections({
  entries,
  onOpen,
  onDelete,
  onScan,
  onAdd,
}: {
  entries: FoodEntry[];
  onOpen: (entry: FoodEntry) => void;
  onDelete: (entry: FoodEntry) => void;
  onScan: (meal: MealType) => void;
  onAdd: (meal: MealType) => void;
}) {
  return (
    <View style={styles.sections}>
      {MEAL_TYPES.map((meal) => (
        <MealSection
          key={meal}
          meal={meal}
          entries={entries.filter((e) => e.mealType === meal).sort((a, b) => a.createdAt.localeCompare(b.createdAt))}
          onOpen={onOpen}
          onDelete={onDelete}
          onScan={() => onScan(meal)}
          onAdd={() => onAdd(meal)}
        />
      ))}
    </View>
  );
}

function MealSection({
  meal,
  entries,
  onOpen,
  onDelete,
  onScan,
  onAdd,
}: {
  meal: MealType;
  entries: FoodEntry[];
  onOpen: (entry: FoodEntry) => void;
  onDelete: (entry: FoodEntry) => void;
  onScan: () => void;
  onAdd: () => void;
}) {
  const theme = useTheme();
  const { label, emoji } = MEAL_META[meal];
  const kcal = Math.round(entries.reduce((t, e) => t + e.calories, 0));

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <View style={[styles.badge, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={styles.emoji}>{emoji}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text variant="heading">{label}</Text>
          <Text variant="caption" color="textSecondary">
            {entries.length === 0
              ? 'Not logged yet'
              : `${kcal} kcal · ${entries.length} ${entries.length === 1 ? 'item' : 'items'}`}
          </Text>
        </View>
        <IconButton
          icon="camera"
          label={`Scan ${label.toLowerCase()}`}
          size={36}
          background={theme.card}
          onPress={onScan}
        />
        <IconButton
          icon="plus"
          label={`Add ${label.toLowerCase()} manually`}
          size={36}
          background={theme.card}
          onPress={onAdd}
        />
      </View>

      {entries.length > 0 && (
        <View style={styles.rows}>
          {entries.map((entry) => (
            <MealRow
              key={entry.id}
              entry={entry}
              showMealType={false}
              onPress={() => onOpen(entry)}
              onDelete={() => onDelete(entry)}
            />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  sections: { gap: Spacing.four },
  section: { gap: Spacing.two + 2 },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + 2 },
  badge: {
    width: 40,
    height: 40,
    borderRadius: 13,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emoji: { fontSize: 20, lineHeight: 26 },
  rows: { gap: Spacing.two },
});
