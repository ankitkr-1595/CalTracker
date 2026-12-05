import { useState } from 'react';
import { Platform, StyleSheet, TextInput, View, type TextStyle } from 'react-native';

import { IconButton, Text } from './ui';

import { Fonts, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type NumberFieldOptions = {
  value: number;
  onChange: (value: number) => void;
  step: number;
  min: number;
  max: number;
  wrap?: boolean;
};

/**
 * State for a numeric text field with −/+ steps. Typed values apply as you
 * type when they're in range; on blur or Enter an out-of-range value is clamped
 * and an empty field reverts to the last value.
 */
export function useNumberField({ value, onChange, step, min, max, wrap = false }: NumberFieldOptions) {
  const [draft, setDraft] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v)));

  const parsed = draft === null || draft === '' ? null : Number(draft);
  const outOfRange = parsed !== null && (parsed < min || parsed > max);

  const handleChange = (text: string) => {
    const digits = text.replace(/[^0-9]/g, '');
    setDraft(digits);
    const n = Number(digits);
    if (digits !== '' && n >= min && n <= max) onChange(n);
  };

  const commit = () => {
    if (parsed !== null && Number.isFinite(parsed)) onChange(clamp(parsed));
    setDraft(null);
  };

  const stepBy = (delta: number) => {
    setDraft(null);
    const next = value + delta;
    if (wrap && next > max) onChange(min);
    // Wrap to the highest value on the step grid, e.g. minute 0 − 5 → 55.
    else if (wrap && next < min) onChange(min + Math.floor((max - min) / step) * step);
    else onChange(clamp(next));
  };

  return {
    focused,
    outOfRange,
    stepBy,
    inputProps: {
      value: draft ?? String(value),
      onChangeText: handleChange,
      onFocus: () => setFocused(true),
      onBlur: () => {
        setFocused(false);
        commit();
      },
      onSubmitEditing: commit,
      keyboardType: 'number-pad' as const,
      returnKeyType: 'done' as const,
      maxLength: String(max).length,
      selectTextOnFocus: true,
      accessibilityHint: `Type a value from ${min} to ${max}`,
    },
  };
}

/** Numeric row: label, −/+ buttons and direct text entry (see useNumberField). */
export function NumberStepper({
  label,
  value,
  onChange,
  step,
  unit,
  color,
  min = 0,
  max = 99999,
  wrap = false,
  a11yLabel,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  step: number;
  unit: string;
  color?: string;
  min?: number;
  max?: number;
  /** −/+ past an end wraps to the other end (e.g. hour 12 → 1). */
  wrap?: boolean;
  /** Screen-reader name when the visible label isn't descriptive enough. */
  a11yLabel?: string;
}) {
  const theme = useTheme();
  const name = a11yLabel ?? label;
  const { focused, outOfRange, stepBy, inputProps } = useNumberField({ value, onChange, step, min, max, wrap });

  return (
    <View style={styles.row}>
      <View style={styles.labelWrap}>
        {color && <View style={[styles.dot, { backgroundColor: color }]} />}
        <Text variant="label" numberOfLines={1} style={{ flexShrink: 1 }}>
          {label}
        </Text>
      </View>
      <IconButton icon="minus" label={`Decrease ${name}`} size={36} onPress={() => stepBy(-step)} />
      <View
        style={[
          styles.valueWrap,
          {
            backgroundColor: theme.cardMuted,
            borderColor: outOfRange ? theme.danger : focused ? theme.text : 'transparent',
          },
        ]}>
        <TextInput
          accessibilityLabel={name}
          {...inputProps}
          style={[styles.input, noWebOutline, { color: outOfRange ? theme.danger : theme.text }]}
        />
        <Text variant="caption" color="textSecondary">
          {unit}
        </Text>
      </View>
      <IconButton icon="plus" label={`Increase ${name}`} size={36} onPress={() => stepBy(step)} />
    </View>
  );
}

// The wrapper's border shows focus, so drop the browser's default ring on web.
// RN's types don't include 'none', which react-native-web supports.
export const noWebOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as TextStyle) : null;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  labelWrap: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  dot: { width: 10, height: 10, borderRadius: 5 },
  valueWrap: {
    width: 104,
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: Spacing.two,
    borderRadius: Radius.sm,
    borderWidth: 1.5,
  },
  input: {
    fontSize: 20,
    fontWeight: '800',
    fontFamily: Fonts.rounded,
    textAlign: 'right',
    width: 60,
    paddingVertical: 6,
  },
});
