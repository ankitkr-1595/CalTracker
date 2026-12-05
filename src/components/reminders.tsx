import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Switch, TextInput, View, type TextStyle } from 'react-native';

import { Icon } from './icon';
import { NumberStepper } from './stepper';
import { Button, Chip, Text } from './ui';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatTime } from '@/lib/date';
import { reminderCopy } from '@/lib/notifications';
import { MAX_REMINDERS, MEAL_TYPES, type MealReminder, type MealType, type TimeOfDay } from '@/lib/types';

const capitalize = (s: string) => s[0].toUpperCase() + s.slice(1);

function newReminderId() {
  return `r-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

const minutesOf = (t: TimeOfDay) => t.hour * 60 + t.minute;

/** Editable list of meal reminders: add, edit, switch off or delete each one. */
export function ReminderList({
  reminders,
  onChange,
}: {
  reminders: MealReminder[];
  onChange: (items: MealReminder[]) => void;
}) {
  const theme = useTheme();
  // The reminder being edited; `isNew` until it's saved the first time.
  const [draft, setDraft] = useState<(MealReminder & { isNew?: boolean }) | null>(null);
  const sorted = [...reminders].sort((a, b) => minutesOf(a.time) - minutesOf(b.time));

  const save = () => {
    if (!draft) return;
    const { isNew, ...reminder } = draft;
    const cleaned = { ...reminder, label: reminder.label.trim() || capitalize(reminder.mealType) };
    onChange(isNew ? [...reminders, cleaned] : reminders.map((r) => (r.id === cleaned.id ? cleaned : r)));
    setDraft(null);
  };

  const remove = (id: string) => {
    onChange(reminders.filter((r) => r.id !== id));
    setDraft(null);
  };

  const add = () =>
    setDraft({
      id: newReminderId(),
      label: 'Snack',
      time: { hour: 16, minute: 0 },
      mealType: 'snack',
      enabled: true,
      isNew: true,
    });

  return (
    <View style={{ gap: Spacing.two }}>
      {sorted.length === 0 && !draft && (
        <Text variant="caption" color="textSecondary">
          No reminders yet. Add one for each meal you want a nudge for.
        </Text>
      )}

      {sorted.map((r) =>
        draft?.id === r.id ? (
          <ReminderEditor
            key={r.id}
            draft={draft}
            onChange={setDraft}
            onSave={save}
            onCancel={() => setDraft(null)}
            onDelete={() => remove(r.id)}
          />
        ) : (
          <Pressable
            key={r.id}
            accessibilityRole="button"
            accessibilityLabel={`Edit ${r.label} reminder at ${formatTime(r.time.hour, r.time.minute)}`}
            onPress={() => setDraft({ ...r })}
            style={({ pressed }) => [styles.row, { backgroundColor: theme.cardMuted, opacity: pressed ? 0.7 : 1 }]}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="label" color={r.enabled ? 'text' : 'textSecondary'}>
                {r.label}
              </Text>
              <Text variant="caption" color="textSecondary">
                {formatTime(r.time.hour, r.time.minute)} · {capitalize(r.mealType)}
              </Text>
            </View>
            <Icon name="edit" size={16} color={theme.textSecondary} />
            <Switch
              accessibilityLabel={`${r.label} reminder on`}
              value={r.enabled}
              onValueChange={(enabled) => onChange(reminders.map((x) => (x.id === r.id ? { ...x, enabled } : x)))}
              trackColor={{ true: theme.success }}
            />
          </Pressable>
        ),
      )}

      {draft?.isNew && (
        <ReminderEditor draft={draft} onChange={setDraft} onSave={save} onCancel={() => setDraft(null)} />
      )}

      {!draft && (
        <Button
          title={reminders.length >= MAX_REMINDERS ? `Up to ${MAX_REMINDERS} reminders` : 'Add reminder'}
          icon="plus"
          variant="secondary"
          disabled={reminders.length >= MAX_REMINDERS}
          onPress={add}
        />
      )}
    </View>
  );
}

function ReminderEditor({
  draft,
  onChange,
  onSave,
  onCancel,
  onDelete,
}: {
  draft: MealReminder & { isNew?: boolean };
  onChange: (next: MealReminder & { isNew?: boolean }) => void;
  onSave: () => void;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = (patch: Partial<MealReminder>) => onChange({ ...draft, ...patch });

  const pm = draft.time.hour >= 12;
  const hour12 = draft.time.hour % 12 === 0 ? 12 : draft.time.hour % 12;
  const setTime = (h12: number, minute: number, isPm: boolean) =>
    set({ time: { hour: (h12 % 12) + (isPm ? 12 : 0), minute } });

  const setMealType = (mealType: MealType) => {
    // Keep a custom name; otherwise follow the meal type.
    const followsType = MEAL_TYPES.some((m) => capitalize(m) === draft.label.trim()) || draft.label.trim() === '';
    set({ mealType, ...(followsType ? { label: capitalize(mealType) } : null) });
  };

  const preview = reminderCopy(draft);

  return (
    <View style={[styles.editor, { borderColor: theme.text, backgroundColor: theme.card }]}>
      <Text variant="heading">{draft.isNew ? 'New reminder' : 'Edit reminder'}</Text>

      <View style={{ gap: Spacing.one }}>
        <Text variant="label">Name</Text>
        <View
          style={[
            styles.nameField,
            { backgroundColor: theme.cardMuted, borderColor: focused ? theme.text : 'transparent' },
          ]}>
          <Icon name="edit" size={16} color={theme.textSecondary} />
          <TextInput
            value={draft.label}
            onChangeText={(label) => set({ label })}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder="e.g. Post-workout shake"
            placeholderTextColor={theme.textSecondary}
            accessibilityLabel="Reminder name"
            maxLength={40}
            style={[styles.nameInput, noWebOutline, { color: theme.text }]}
          />
        </View>
      </View>

      <View style={{ gap: Spacing.one }}>
        <Text variant="label">Meal</Text>
        <View style={styles.chips}>
          {MEAL_TYPES.map((m) => (
            <Chip key={m} label={capitalize(m)} selected={draft.mealType === m} onPress={() => setMealType(m)} />
          ))}
        </View>
        <Text variant="caption" color="textSecondary">
          Skipped on days you&apos;ve already logged a {draft.mealType}.
        </Text>
      </View>

      <View style={{ gap: Spacing.one }}>
        <View style={styles.timeHeader}>
          <Text variant="label" style={{ flex: 1 }}>
            Time · {formatTime(draft.time.hour, draft.time.minute)}
          </Text>
          <Chip label="AM" selected={!pm} onPress={() => setTime(hour12, draft.time.minute, false)} />
          <Chip label="PM" selected={pm} onPress={() => setTime(hour12, draft.time.minute, true)} />
        </View>
        <NumberStepper
          label="Hour"
          unit=""
          step={1}
          min={1}
          max={12}
          wrap
          value={hour12}
          onChange={(h) => setTime(h, draft.time.minute, pm)}
        />
        <NumberStepper
          label="Minute"
          unit=""
          step={5}
          min={0}
          max={59}
          wrap
          value={draft.time.minute}
          onChange={(m) => setTime(hour12, m, pm)}
        />
      </View>

      <View style={[styles.preview, { backgroundColor: theme.cardMuted }]}>
        <Icon name="bell" size={16} color={theme.textSecondary} />
        <View style={{ flex: 1 }}>
          <Text variant="label">{preview.title}</Text>
          <Text variant="caption" color="textSecondary">
            {preview.body}
          </Text>
        </View>
      </View>

      <View style={styles.actions}>
        <Button title="Cancel" variant="ghost" onPress={onCancel} style={{ flex: 1 }} />
        <Button title={draft.isNew ? 'Add' : 'Save'} icon="check" onPress={onSave} style={{ flex: 1 }} />
      </View>
      {onDelete && (
        <Button
          title={confirmDelete ? 'Tap again to delete' : 'Delete reminder'}
          icon="trash"
          variant="danger"
          onPress={() => (confirmDelete ? onDelete() : setConfirmDelete(true))}
        />
      )}
    </View>
  );
}

// The field's border shows focus, so drop the browser's default ring on web.
const noWebOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as TextStyle) : null;

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
    paddingLeft: Spacing.three,
    paddingRight: Spacing.two,
    borderRadius: Radius.sm,
  },
  editor: { gap: Spacing.three, padding: Spacing.three, borderRadius: Radius.md, borderWidth: 1.5 },
  nameField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.sm,
    borderWidth: 1.5,
  },
  nameInput: { flex: 1, fontSize: 16, fontWeight: '600', paddingVertical: Spacing.two + 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  timeHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  preview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: Radius.sm,
  },
  actions: { flexDirection: 'row', gap: Spacing.two },
});
