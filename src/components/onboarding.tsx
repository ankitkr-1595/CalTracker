import { useEffect, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withTiming, Easing } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from './icon';
import { noWebOutline, useNumberField } from './stepper';
import { IconButton, Text } from './ui';

import { Fonts, MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { bmiCategory } from '@/lib/targets';

/** Dark pill button with an orange arrow, shared by the intro and each step. */
export function PrimaryCta({
  title,
  onPress,
  disabled,
  icon = 'right',
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  icon?: 'right' | 'check';
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.cta,
        {
          backgroundColor: theme.primary,
          opacity: disabled ? 0.35 : pressed ? 0.85 : 1,
          transform: [{ scale: pressed && !disabled ? 0.98 : 1 }],
        },
      ]}>
      <Text variant="heading" style={{ color: theme.onPrimary, flex: 1 }}>
        {title}
      </Text>
      <View style={[styles.ctaArrow, { backgroundColor: theme.calories }]}>
        <Icon name={icon} size={22} color="#fff" />
      </View>
    </Pressable>
  );
}

/** Segmented progress: one bar per step, the done part filled in orange. */
function StepProgress({ step, total }: { step: number; total: number }) {
  const theme = useTheme();
  return (
    <View style={styles.progress} accessibilityRole="progressbar" accessibilityLabel={`Step ${step} of ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={[styles.progressTrack, { backgroundColor: theme.track }]}>
          <ProgressFill filled={i < step} color={theme.calories} />
        </View>
      ))}
    </View>
  );
}

function ProgressFill({ filled, color }: { filled: boolean; color: string }) {
  const width = useSharedValue(0);
  useEffect(() => {
    width.value = withTiming(filled ? 100 : 0, { duration: 450, easing: Easing.out(Easing.cubic) });
  }, [filled, width]);
  const style = useAnimatedStyle(() => ({ width: `${width.value}%` }));
  return <Animated.View style={[styles.progressFill, { backgroundColor: color }, style]} />;
}

/**
 * Full-screen onboarding step: back button and progress on top, a large
 * title, scrolling content, and the main button pinned to the bottom.
 */
export function OnboardingStep({
  step,
  total,
  eyebrow,
  title,
  subtitle,
  onBack,
  children,
  footerNote,
  cta,
}: {
  step: number;
  total: number;
  eyebrow?: string;
  title: string;
  subtitle?: string;
  onBack: () => void;
  children: ReactNode;
  footerNote?: string;
  cta: { title: string; onPress: () => void; disabled?: boolean; icon?: 'right' | 'check' };
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <View style={[styles.header, { paddingTop: insets.top + Spacing.two }]}>
        <IconButton icon="left" label="Back" size={40} background={theme.card} onPress={onBack} />
        <StepProgress step={step} total={total} />
        <Text variant="label" color="textSecondary" style={styles.stepCount}>
          {step}/{total}
        </Text>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <Animated.View entering={FadeInDown.duration(350)} style={styles.titleBlock}>
          <Text variant="caption" color="calories" style={styles.eyebrow}>
            {eyebrow ?? `STEP ${step} OF ${total}`}
          </Text>
          <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
          {subtitle && <Text color="textSecondary">{subtitle}</Text>}
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(80).duration(400)} style={styles.sections}>
          {children}
        </Animated.View>
      </ScrollView>

      <View
        style={[
          styles.footer,
          {
            paddingBottom: insets.bottom + Spacing.three,
            backgroundColor: theme.background,
            borderColor: theme.border,
          },
        ]}>
        {footerNote && (
          <Text variant="caption" color="textSecondary" style={{ textAlign: 'center' }}>
            {footerNote}
          </Text>
        )}
        <PrimaryCta {...cta} />
      </View>
    </View>
  );
}

/** A titled group inside a step. */
export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text variant="label" color="textSecondary" style={styles.sectionTitle}>
          {title.toUpperCase()}
        </Text>
        {action}
      </View>
      {children}
    </View>
  );
}

/** Selectable card with an emoji badge; used for gender, activity and goals. */
export function OptionTile({
  emoji,
  label,
  description,
  selected,
  onPress,
  layout = 'row',
}: {
  emoji: string;
  label: string;
  description?: string;
  selected: boolean;
  onPress: () => void;
  /** `row`: full-width list item. `tile`: stacked, for grids. */
  layout?: 'row' | 'tile';
}) {
  const theme = useTheme();
  const tile = layout === 'tile';
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={description ? `${label}. ${description}` : label}
      onPress={onPress}
      style={({ pressed }) => [
        tile ? styles.tile : styles.rowOption,
        {
          backgroundColor: theme.card,
          borderColor: selected ? theme.calories : theme.border,
          borderWidth: selected ? 2 : 1,
          transform: [{ scale: pressed ? 0.98 : 1 }],
        },
      ]}>
      <View style={[styles.emojiBadge, { backgroundColor: selected ? `${theme.calories}22` : theme.cardMuted }]}>
        <Text style={styles.emoji}>{emoji}</Text>
      </View>
      <View style={tile ? styles.tileText : { flex: 1, gap: 2 }}>
        <Text variant="label" style={tile ? { textAlign: 'center' } : undefined}>
          {label}
        </Text>
        {description && (
          <Text variant="caption" color="textSecondary" style={tile ? { textAlign: 'center' } : undefined}>
            {description}
          </Text>
        )}
      </View>
      {!tile && (
        <View
          style={[
            styles.radio,
            {
              borderColor: selected ? theme.calories : theme.border,
              backgroundColor: selected ? theme.calories : 'transparent',
            },
          ]}>
          {selected && <Icon name="check" size={14} color="#fff" />}
        </View>
      )}
    </Pressable>
  );
}

/** iOS-style segmented control. */
export function Segmented<K extends string>({
  options,
  value,
  onChange,
}: {
  options: { key: K; label: string }[];
  value: K;
  onChange: (key: K) => void;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.segmented, { backgroundColor: theme.cardMuted }]} accessibilityRole="tablist">
      {options.map((o) => {
        const selected = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(o.key)}
            style={[styles.segment, selected && [styles.segmentOn, { backgroundColor: theme.card }]]}>
            <Text variant="label" color={selected ? 'text' : 'textSecondary'}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Card with a large typed number between round −/+ buttons. */
export function MeasureCard({
  label,
  value,
  onChange,
  unit,
  min,
  max,
  step = 1,
  caption,
  accessory,
  accent,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  unit: string;
  min: number;
  max: number;
  step?: number;
  caption?: ReactNode;
  /** Shown at the top right, e.g. a unit switch. */
  accessory?: ReactNode;
  accent?: string;
}) {
  const theme = useTheme();
  const { focused, outOfRange, stepBy, inputProps } = useNumberField({ value, onChange, step, min, max });
  const color = outOfRange ? theme.danger : theme.text;
  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: focused ? theme.text : theme.border }]}>
      <View style={styles.measureHeader}>
        <View style={styles.measureLabel}>
          {accent && <View style={[styles.dot, { backgroundColor: accent }]} />}
          <Text variant="label">{label}</Text>
        </View>
        {accessory}
      </View>
      <View style={styles.measureRow}>
        <IconButton icon="minus" label={`Decrease ${label}`} size={44} onPress={() => stepBy(-step)} />
        <View style={styles.measureValue}>
          <TextInput
            accessibilityLabel={label}
            {...inputProps}
            style={[styles.bigInput, noWebOutline, { color, width: Math.max(1, inputProps.value.length) * 27 + 8 }]}
          />
          <Text variant="heading" color="textSecondary">
            {unit}
          </Text>
        </View>
        <IconButton icon="plus" label={`Increase ${label}`} size={44} onPress={() => stepBy(step)} />
      </View>
      {caption && (
        <Text variant="caption" color={outOfRange ? 'danger' : 'textSecondary'} style={{ textAlign: 'center' }}>
          {outOfRange ? `Enter ${min}–${max} ${unit}` : caption}
        </Text>
      )}
    </View>
  );
}

const BMI_MIN = 15;
const BMI_MAX = 40;
const BMI_BANDS = [
  { upTo: 18.5, color: 'fat' },
  { upTo: 25, color: 'success' },
  { upTo: 30, color: 'carbs' },
  { upTo: BMI_MAX, color: 'danger' },
] as const;
const bmiPosition = (v: number) => Math.min(1, Math.max(0, (v - BMI_MIN) / (BMI_MAX - BMI_MIN)));

/** BMI with a coloured scale and markers for now and (optionally) the target. */
export function BmiGauge({ value, target }: { value: number; target?: number }) {
  const theme = useTheme();
  const category = bmiCategory(value);
  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <View style={styles.bmiTop}>
        <View style={{ gap: 2 }}>
          <Text variant="caption" color="textSecondary">
            YOUR BMI
          </Text>
          <Text style={[styles.bmiValue, { color: theme.text }]}>{value.toFixed(1)}</Text>
        </View>
        <View style={[styles.pill, { backgroundColor: `${theme[category.color]}22` }]}>
          <Text variant="label" color={category.color}>
            {category.label}
          </Text>
        </View>
      </View>
      <View>
        <View style={styles.bmiBar}>
          {BMI_BANDS.map((b, i) => {
            const from = i === 0 ? BMI_MIN : BMI_BANDS[i - 1].upTo;
            return <View key={b.upTo} style={{ flex: b.upTo - from, backgroundColor: theme[b.color] }} />;
          })}
        </View>
        <View
          style={[
            styles.marker,
            { left: `${bmiPosition(value) * 100}%`, borderColor: theme.text, backgroundColor: theme.card },
          ]}
        />
        {target !== undefined && (
          <View
            style={[
              styles.marker,
              styles.targetMarker,
              { left: `${bmiPosition(target) * 100}%`, borderColor: theme.text },
            ]}
          />
        )}
      </View>
      <View style={styles.bmiLegend}>
        <Text variant="caption" color="textSecondary">
          Under 18.5
        </Text>
        <Text variant="caption" color="textSecondary">
          18.5–25 healthy
        </Text>
        <Text variant="caption" color="textSecondary">
          30+
        </Text>
      </View>
      {target !== undefined && (
        <Text variant="caption" color="textSecondary">
          ◇ At your target: {target.toFixed(1)} ({bmiCategory(target).label})
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 60,
    paddingLeft: Spacing.four,
    paddingRight: 6,
    borderRadius: Radius.pill,
  },
  ctaArrow: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.two,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  progress: { flex: 1, flexDirection: 'row', gap: 6 },
  progressTrack: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 3 },
  stepCount: { minWidth: 28, textAlign: 'right' },
  content: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.five,
    gap: Spacing.four,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  titleBlock: { gap: Spacing.two },
  eyebrow: { fontWeight: '800', letterSpacing: 1 },
  title: { fontSize: 34, lineHeight: 38, fontWeight: '800', letterSpacing: -1 },
  sections: { gap: Spacing.four },
  footer: {
    gap: Spacing.two,
    paddingTop: Spacing.three,
    paddingHorizontal: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  section: { gap: Spacing.two + 4 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { letterSpacing: 0.8, fontSize: 12 },
  rowOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three - 2,
    borderRadius: Radius.md + 2,
  },
  tile: {
    flex: 1,
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.two,
    borderRadius: Radius.md + 2,
  },
  tileText: { gap: 2, alignItems: 'center' },
  emojiBadge: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 22, lineHeight: 28 },
  radio: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  segmented: { flexDirection: 'row', padding: 3, borderRadius: Radius.pill },
  segment: { paddingVertical: 6, paddingHorizontal: Spacing.three, borderRadius: Radius.pill },
  segmentOn: {
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  card: { borderRadius: Radius.lg, borderWidth: 1, padding: Spacing.three, gap: Spacing.three },
  measureHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 32 },
  measureLabel: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  dot: { width: 10, height: 10, borderRadius: 5 },
  measureRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  measureValue: { flex: 1, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 4 },
  bigInput: {
    fontSize: 44,
    lineHeight: 52,
    fontWeight: '800',
    fontFamily: Fonts.rounded,
    letterSpacing: -1,
    textAlign: 'center',
    padding: 0,
  },
  bmiTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  bmiValue: { fontSize: 40, lineHeight: 46, fontWeight: '800', fontFamily: Fonts.rounded, letterSpacing: -1 },
  pill: { paddingHorizontal: Spacing.three, paddingVertical: Spacing.two - 2, borderRadius: Radius.pill },
  bmiBar: { flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', gap: 2 },
  marker: {
    position: 'absolute',
    top: -5,
    width: 20,
    height: 20,
    marginLeft: -10,
    borderRadius: 10,
    borderWidth: 3,
  },
  targetMarker: {
    backgroundColor: 'transparent',
    borderStyle: 'dashed',
    transform: [{ rotate: '45deg' }],
    borderRadius: 4,
  },
  bmiLegend: { flexDirection: 'row', justifyContent: 'space-between' },
});
