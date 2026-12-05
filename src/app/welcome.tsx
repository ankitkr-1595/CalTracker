import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HERO_HEIGHT, HERO_WIDTH, HeroArt } from '@/components/hero-art';
import { Icon } from '@/components/icon';
import { Logo } from '@/components/logo';
import {
  BmiGauge,
  MeasureCard,
  OnboardingStep,
  OptionTile,
  PrimaryCta,
  Section,
  Segmented,
} from '@/components/onboarding';
import { NumberStepper } from '@/components/stepper';
import { IconButton, Text } from '@/components/ui';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { notificationsSupported, requestNotificationPermission } from '@/lib/notifications';
import {
  ACTIVITY_LEVELS,
  bmi,
  calculateTargets,
  cmToIn,
  defaultTargetWeight,
  formatFeetInches,
  formatWeight,
  goalAdjustmentText,
  hasTargetWeight,
  GENDERS,
  inToCm,
  isTargetValid,
  kgToLb,
  lbToKg,
  MAX_PACE_KG,
  MIN_PACE_KG,
  PACE_OPTIONS_KG,
  recommendedMaxPaceKg,
  weeklyChangeKg,
  weeksToTarget,
  type TargetBreakdown,
  WEIGHT_GOALS,
} from '@/lib/targets';
import type { ActivityLevel, BodyProfile, Gender, Goals, WeightGoal } from '@/lib/types';
import { useApp } from '@/store/app-store';

type Draft = Omit<BodyProfile, 'gender'> & { gender: Gender | null };

const DEFAULT_DRAFT: Draft = {
  gender: null,
  age: 30,
  heightCm: 170,
  weightKg: 70,
  heightUnit: 'cm',
  weightUnit: 'kg',
  activity: 'light',
  goal: 'maintain',
};

export default function WelcomeScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const { settings, updateSettings } = useApp();
  const params = useLocalSearchParams<{ step?: string }>();
  const [step, setStep] = useState<'intro' | 'profile' | 'goal'>(params.step === 'profile' ? 'profile' : 'intro');
  const [draft, setDraft] = useState<Draft>(settings.profile ?? DEFAULT_DRAFT);
  const [goals, setGoals] = useState<Goals>(settings.goals);
  const update = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));

  const profile: BodyProfile | null = draft.gender ? { ...draft, gender: draft.gender } : null;
  const breakdown = profile ? calculateTargets(profile) : null;
  const bmiValue = bmi(draft.weightKg, draft.heightCm);

  /** Keeps the target weight if it still fits the goal, otherwise picks a default. */
  const targetFor = (goal: WeightGoal, d: Draft = draft) =>
    !hasTargetWeight(goal)
      ? undefined
      : isTargetValid(goal, d.weightKg, d.targetWeightKg)
        ? d.targetWeightKg
        : defaultTargetWeight(goal, d.weightKg, d.heightCm);

  const chooseGoal = (goal: WeightGoal) => {
    const targetWeightKg = targetFor(goal);
    // A pace picked for losing doesn't carry over to gaining, and vice versa.
    const weeklyRateKg = goal === draft.goal ? draft.weeklyRateKg : undefined;
    update({ goal, targetWeightKg, weeklyRateKg });
    if (profile) setGoals(calculateTargets({ ...profile, goal, targetWeightKg, weeklyRateKg }).goals);
  };

  /** Target weight and pace both change the daily targets, so recalculate them. */
  const changeTargetWeight = (targetWeightKg: number) => {
    update({ targetWeightKg });
    if (profile) setGoals(calculateTargets({ ...profile, targetWeightKg }).goals);
  };
  const changePace = (weeklyRateKg: number) => {
    update({ weeklyRateKg });
    if (profile) setGoals(calculateTargets({ ...profile, weeklyRateKg }).goals);
  };

  const finish = async () => {
    if (settings.onboarded) {
      await updateSettings({ goals, profile: profile ?? undefined });
      goBack();
      return;
    }
    const granted = await requestNotificationPermission();
    await updateSettings({
      onboarded: true,
      goals,
      profile: profile ?? undefined,
      reminders: {
        ...settings.reminders,
        enabled: settings.reminders.enabled && (granted || !notificationsSupported),
      },
    });
    router.replace('/');
  };

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/settings'));

  const leaveProfile = () => {
    if (params.step === 'profile') goBack();
    else setStep('intro');
  };

  const toGoalStep = () => {
    if (!profile) return;
    const targetWeightKg = targetFor(draft.goal);
    setGoals(calculateTargets({ ...profile, targetWeightKg }).goals);
    update({ targetWeightKg });
    setStep('goal');
  };

  if (step === 'profile') {
    const imperialWeight = draft.weightUnit === 'lb';
    const imperialHeight = draft.heightUnit === 'in';
    return (
      <OnboardingStep
        step={1}
        total={2}
        eyebrow={settings.onboarded ? 'UPDATE YOUR PROFILE' : undefined}
        title="Tell us about you"
        subtitle="We use this to work out your BMI and how much energy you burn each day."
        onBack={leaveProfile}
        footerNote={draft.gender ? undefined : 'Choose a gender to continue'}
        cta={{ title: 'Continue', disabled: !profile, onPress: toGoalStep }}>
        <Section title="Gender">
          <View style={styles.tileRow}>
            {GENDERS.map((g) => (
              <OptionTile
                key={g.key}
                layout="tile"
                emoji={GENDER_EMOJI[g.key]}
                label={g.label}
                selected={draft.gender === g.key}
                onPress={() => update({ gender: g.key })}
              />
            ))}
          </View>
        </Section>

        <Section title="Body">
          <MeasureCard
            label="Age"
            unit="yrs"
            min={15}
            max={100}
            value={draft.age}
            onChange={(age) => update({ age })}
          />
          {imperialHeight ? (
            <MeasureCard
              key="height-in"
              label="Height"
              unit="in"
              min={39}
              max={98}
              value={Math.round(cmToIn(draft.heightCm))}
              onChange={(inches) => update({ heightCm: inToCm(inches) })}
              caption={formatFeetInches(cmToIn(draft.heightCm))}
              accessory={<HeightUnits draft={draft} update={update} />}
            />
          ) : (
            <MeasureCard
              key="height-cm"
              label="Height"
              unit="cm"
              min={100}
              max={250}
              value={Math.round(draft.heightCm)}
              onChange={(heightCm) => update({ heightCm })}
              caption={`≈ ${formatFeetInches(cmToIn(draft.heightCm))}`}
              accessory={<HeightUnits draft={draft} update={update} />}
            />
          )}
          {imperialWeight ? (
            <MeasureCard
              key="weight-lb"
              label="Weight"
              unit="lbs"
              min={66}
              max={660}
              value={Math.round(kgToLb(draft.weightKg))}
              onChange={(lb) => update({ weightKg: lbToKg(lb) })}
              caption={`≈ ${Math.round(draft.weightKg)} kg`}
              accessory={<WeightUnits draft={draft} update={update} />}
            />
          ) : (
            <MeasureCard
              key="weight-kg"
              label="Weight"
              unit="kg"
              min={30}
              max={300}
              value={Math.round(draft.weightKg)}
              onChange={(weightKg) => update({ weightKg })}
              caption={`≈ ${Math.round(kgToLb(draft.weightKg))} lbs`}
              accessory={<WeightUnits draft={draft} update={update} />}
            />
          )}
        </Section>

        <Section title="How active are you?">
          <View style={{ gap: Spacing.two }}>
            {ACTIVITY_LEVELS.map((a) => (
              <OptionTile
                key={a.key}
                emoji={ACTIVITY_EMOJI[a.key]}
                label={a.label}
                description={a.description}
                selected={draft.activity === a.key}
                onPress={() => update({ activity: a.key })}
              />
            ))}
          </View>
        </Section>
      </OnboardingStep>
    );
  }

  if (step === 'goal' && breakdown) {
    const showTarget = hasTargetWeight(draft.goal) && draft.targetWeightKg !== undefined;
    return (
      <OnboardingStep
        step={2}
        total={2}
        eyebrow={settings.onboarded ? 'UPDATE YOUR TARGETS' : undefined}
        title="What's your goal?"
        subtitle="Pick one and we'll build your daily calorie and macro plan."
        onBack={() => setStep('profile')}
        footerNote={
          notificationsSupported && !settings.onboarded
            ? 'Next we’ll ask to send you meal reminders and streak alerts.'
            : undefined
        }
        cta={{ title: settings.onboarded ? 'Save targets' : 'Start tracking', icon: 'check', onPress: finish }}>
        <Section title="Goal">
          <View style={{ gap: Spacing.two }}>
            {[WEIGHT_GOALS.slice(0, 2), WEIGHT_GOALS.slice(2)].map((row, i) => (
              <View key={i} style={styles.tileRow}>
                {row.map((g) => (
                  <OptionTile
                    key={g.key}
                    layout="tile"
                    emoji={GOAL_META[g.key].emoji}
                    label={g.label}
                    description={GOAL_META[g.key].short}
                    selected={draft.goal === g.key}
                    onPress={() => chooseGoal(g.key)}
                  />
                ))}
              </View>
            ))}
          </View>
        </Section>

        <BmiGauge value={bmiValue} target={showTarget ? bmi(draft.targetWeightKg!, draft.heightCm) : undefined} />
        {bmiValue < 18.5 && draft.goal === 'lose' && (
          <Text variant="caption" color="danger">
            Your BMI is already below the healthy range. Consider maintaining or gaining, and check with a doctor before
            losing weight.
          </Text>
        )}

        {showTarget && (
          <Section title="Your target">
            <TargetWeightCard
              draft={draft}
              targetKg={draft.targetWeightKg!}
              paceKg={breakdown.paceKg}
              onChange={changeTargetWeight}
            />
            <PaceCard key={draft.goal} draft={draft} breakdown={breakdown} onChange={changePace} />
          </Section>
        )}

        <PlanCard draft={draft} breakdown={breakdown} goals={goals} setGoals={setGoals} />
      </OnboardingStep>
    );
  }

  // Shrink the hero on small phones so the whole intro fits without scrolling.
  // ~400 is the logo, headline, button and spacing below and above it.
  const heroScale = Math.max(
    0.7,
    Math.min(
      1,
      (Math.min(window.width, MaxContentWidth) - Spacing.four * 2) / HERO_WIDTH,
      (window.height - insets.top - insets.bottom - 400) / HERO_HEIGHT,
    ),
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.background }}
      contentContainerStyle={[
        styles.intro,
        {
          paddingTop: insets.top + Spacing.four,
          paddingBottom: insets.bottom + Spacing.four,
        },
      ]}>
      <Animated.View entering={FadeIn.duration(400)} style={styles.brand}>
        <Logo size={30} />
      </Animated.View>

      <Animated.View entering={ZoomIn.springify().damping(14)} style={styles.heroArea}>
        <HeroArt scale={heroScale} />
      </Animated.View>

      <View style={styles.bottom}>
        <Animated.View entering={FadeInDown.delay(150).springify().damping(16)} style={styles.headline}>
          <Text style={styles.bigTitle}>
            AI nutrition,{'\n'}made <Text style={[styles.bigTitle, { color: theme.calories }]}>simple</Text>
          </Text>
          <Text color="textSecondary">From snapping to tracking — everything happens automatically.</Text>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(300).springify().damping(16)} style={styles.cta}>
          <PrimaryCta
            title={settings.onboarded ? 'Done' : 'Get started'}
            onPress={() => (settings.onboarded ? router.back() : setStep('profile'))}
          />
          {!settings.onboarded && (
            <Text variant="caption" color="textSecondary" style={{ textAlign: 'center' }}>
              2 quick steps · under a minute
            </Text>
          )}
        </Animated.View>
      </View>
    </ScrollView>
  );
}

const GENDER_EMOJI: Record<Gender, string> = { male: '👨', female: '👩', other: '🧑' };
const ACTIVITY_EMOJI: Record<ActivityLevel, string> = {
  sedentary: '🛋️',
  light: '🚶',
  moderate: '🏃',
  active: '🏋️',
  very: '⚡',
};
const GOAL_META: Record<WeightGoal, { emoji: string; short: string }> = {
  lose: { emoji: '📉', short: 'Burn fat at your pace' },
  maintain: { emoji: '⚖️', short: 'Stay where you are' },
  gain: { emoji: '📈', short: 'Lean, steady gain' },
  recomp: { emoji: '💪', short: 'High protein + training' },
};

type UpdateDraft = (patch: Partial<Draft>) => void;

function HeightUnits({ draft, update }: { draft: Draft; update: UpdateDraft }) {
  return (
    <Segmented
      options={[
        { key: 'cm', label: 'cm' },
        { key: 'in', label: 'in' },
      ]}
      value={draft.heightUnit}
      onChange={(heightUnit) => update({ heightUnit })}
    />
  );
}

function WeightUnits({ draft, update }: { draft: Draft; update: UpdateDraft }) {
  return (
    <Segmented
      options={[
        { key: 'kg', label: 'kg' },
        { key: 'lb', label: 'lbs' },
      ]}
      value={draft.weightUnit}
      onChange={(weightUnit) => update({ weightUnit })}
    />
  );
}

function TargetWeightCard({
  draft,
  targetKg,
  paceKg,
  onChange,
}: {
  draft: Draft;
  targetKg: number;
  /** Weekly change the calories support. */
  paceKg: number;
  onChange: (kg: number) => void;
}) {
  const theme = useTheme();
  const [now] = useState(() => Date.now());
  const losing = draft.goal === 'lose';
  const lb = draft.weightUnit === 'lb';
  const current = lb ? Math.round(kgToLb(draft.weightKg)) : Math.round(draft.weightKg);
  // The bounds keep the target on the right side of the current weight.
  const min = losing ? (lb ? 66 : 30) : current + 1;
  const max = losing ? current - 1 : lb ? 660 : 300;
  const weeks = weeksToTarget({ goal: draft.goal, weightKg: draft.weightKg, targetWeightKg: targetKg }, paceKg);
  const reachBy = new Date(now + weeks * 7 * 24 * 60 * 60 * 1000).toLocaleDateString(undefined, {
    month: 'short',
    year: 'numeric',
  });

  return (
    <MeasureCard
      label="Target weight"
      accent={theme.success}
      unit={lb ? 'lbs' : 'kg'}
      min={min}
      max={max}
      value={lb ? Math.round(kgToLb(targetKg)) : Math.round(targetKg)}
      onChange={(v) => onChange(lb ? lbToKg(v) : v)}
      accessory={
        <Text variant="caption" color="textSecondary">
          Now {formatWeight(draft.weightKg, draft.weightUnit)}
        </Text>
      }
      caption={`${losing ? '−' : '+'}${formatWeight(Math.abs(draft.weightKg - targetKg), draft.weightUnit)} · about ${weeks} ${
        weeks === 1 ? 'week' : 'weeks'
      } · around ${reachBy}`}
    />
  );
}

const formatPace = (kg: number, lb: boolean) =>
  lb ? `${Math.round(kgToLb(kg) * 10) / 10} lbs` : `${Math.round(kg * 100) / 100} kg`;

/** Weekly pace for losing or gaining: presets plus a custom amount up to 2 kg. */
function PaceCard({
  draft,
  breakdown,
  onChange,
}: {
  draft: Draft;
  breakdown: TargetBreakdown;
  onChange: (kg: number) => void;
}) {
  const theme = useTheme();
  const losing = draft.goal === 'lose';
  const lb = draft.weightUnit === 'lb';
  const rate = weeklyChangeKg(draft);
  const isPreset = (PACE_OPTIONS_KG as readonly number[]).includes(rate);
  const [custom, setCustom] = useState(!isPreset);
  const tooFast = rate > recommendedMaxPaceKg(draft.goal, draft.weightKg) + 1e-9;
  // Custom steps of 0.05 kg, kept on the grid and within 0.1–2 kg.
  const stepBy = (delta: number) =>
    onChange(Math.min(MAX_PACE_KG, Math.max(MIN_PACE_KG, Math.round((rate + delta) * 20) / 20)));

  const pill = (key: string, top: string, bottom: string, selected: boolean, onPress: () => void) => (
    <Pressable
      key={key}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={`${top} ${bottom}`}
      onPress={onPress}
      style={[
        styles.pacePill,
        {
          backgroundColor: selected ? theme.primary : theme.cardMuted,
        },
      ]}>
      <Text variant="label" style={{ color: selected ? theme.onPrimary : theme.text, fontWeight: '800' }}>
        {top}
      </Text>
      <Text variant="caption" style={{ color: selected ? theme.onPrimary : theme.textSecondary, opacity: 0.8 }}>
        {bottom}
      </Text>
    </Pressable>
  );

  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <Text variant="label">How much do you want to {losing ? 'lose' : 'gain'} a week?</Text>
      <View style={styles.paceRow}>
        {PACE_OPTIONS_KG.map((kg) =>
          pill(String(kg), String(kg), 'kg/wk', !custom && rate === kg, () => {
            setCustom(false);
            onChange(kg);
          }),
        )}
        {pill('custom', '•••', 'Custom', custom, () => setCustom(true))}
      </View>

      {custom && (
        <View style={styles.paceStepper}>
          <IconButton
            icon="minus"
            label="Slower pace"
            size={40}
            disabled={rate <= MIN_PACE_KG}
            onPress={() => stepBy(-0.05)}
          />
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text variant="number">{Math.round(rate * 100) / 100} kg a week</Text>
            <Text variant="caption" color="textSecondary">
              {lb ? `about ${formatPace(rate, true)} · ` : ''}up to {MAX_PACE_KG} kg
            </Text>
          </View>
          <IconButton
            icon="plus"
            label="Faster pace"
            size={40}
            disabled={rate >= MAX_PACE_KG}
            onPress={() => stepBy(0.05)}
          />
        </View>
      )}

      <Text variant="caption" color="textSecondary">
        {losing ? '−' : '+'}
        {Math.abs(breakdown.goals.calories - breakdown.maintenance)} kcal a day
        {lb && !custom ? ` · ${formatPace(rate, true)} a week` : ''}. Your plan below updates to match.
      </Text>
      {tooFast && (
        <Text variant="caption" color="carbs">
          {losing
            ? 'Losing more than about 1% of your body weight a week can cost muscle. Above 1 kg a week, check with a doctor first.'
            : 'Gaining faster than 0.5 kg a week adds mostly fat rather than muscle.'}
        </Text>
      )}
      {breakdown.floorKcal !== undefined && losing && (
        <Text variant="caption" color="danger">
          This pace would take you below the {breakdown.floorKcal} kcal safe minimum, so calories stay at{' '}
          {breakdown.floorKcal} and you&apos;ll lose about {formatPace(breakdown.paceKg, lb)} a week.
        </Text>
      )}
    </View>
  );
}

const MACROS = [
  { key: 'protein', label: 'Protein', kcalPerG: 4 },
  { key: 'carbs', label: 'Carbs', kcalPerG: 4 },
  { key: 'fat', label: 'Fat', kcalPerG: 9 },
  { key: 'fiber', label: 'Fiber', kcalPerG: 0 },
] as const;

/** The daily plan: big calorie number, macro tiles, and an optional editor. */
function PlanCard({
  draft,
  breakdown,
  goals,
  setGoals,
}: {
  draft: Draft;
  breakdown: TargetBreakdown;
  goals: Goals;
  setGoals: (goals: Goals) => void;
}) {
  const theme = useTheme();
  const [editing, setEditing] = useState(false);
  const adjustment = goalAdjustmentText(draft);
  const edited = (Object.keys(goals) as (keyof Goals)[]).some((k) => goals[k] !== breakdown.goals[k]);

  return (
    <View style={[styles.card, styles.planCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <View style={styles.planHeader}>
        <Text variant="label" color="textSecondary" style={{ letterSpacing: 0.8, fontSize: 12 }}>
          YOUR DAILY PLAN
        </Text>
        <Pressable accessibilityRole="button" onPress={() => setEditing((e) => !e)} hitSlop={8}>
          <Text variant="label" color="calories">
            {editing ? 'Done' : 'Customize'}
          </Text>
        </Pressable>
      </View>

      <View style={styles.planCalories}>
        <View style={[styles.flameBadge, { backgroundColor: `${theme.calories}22` }]}>
          <Icon name="flame" size={26} color={theme.calories} />
        </View>
        <View>
          <Text style={[styles.planKcal, { color: theme.text }]}>{goals.calories.toLocaleString()}</Text>
          <Text variant="label" color="textSecondary">
            kcal a day
          </Text>
        </View>
      </View>

      <View style={styles.macroGrid}>
        {MACROS.map((m) => {
          const color = theme[m.key];
          const share = m.kcalPerG
            ? Math.round(((goals[m.key] * m.kcalPerG) / Math.max(1, goals.calories)) * 100)
            : null;
          return (
            <View key={m.key} style={[styles.macroTile, { backgroundColor: theme.cardMuted }]}>
              <View style={[styles.macroBar, { backgroundColor: color }]} />
              <Text variant="number">
                {goals[m.key]}
                <Text variant="label" color="textSecondary">
                  {' '}
                  g
                </Text>
              </Text>
              <Text variant="caption" color="textSecondary">
                {m.label}
                {share !== null ? ` · ${share}%` : ''}
              </Text>
            </View>
          );
        })}
      </View>

      {editing && (
        <View style={{ gap: Spacing.three }}>
          <NumberStepper
            label="Calories"
            unit="kcal"
            step={50}
            min={800}
            max={6000}
            color={theme.calories}
            value={goals.calories}
            onChange={(calories) => setGoals({ ...goals, calories })}
          />
          <NumberStepper
            label="Protein"
            unit="g"
            step={5}
            max={500}
            color={theme.protein}
            value={goals.protein}
            onChange={(protein) => setGoals({ ...goals, protein })}
          />
          <NumberStepper
            label="Carbs"
            unit="g"
            step={5}
            max={800}
            color={theme.carbs}
            value={goals.carbs}
            onChange={(carbs) => setGoals({ ...goals, carbs })}
          />
          <NumberStepper
            label="Fat"
            unit="g"
            step={5}
            max={300}
            color={theme.fat}
            value={goals.fat}
            onChange={(fat) => setGoals({ ...goals, fat })}
          />
          <NumberStepper
            label="Fiber"
            unit="g"
            step={1}
            max={100}
            color={theme.fiber}
            value={goals.fiber}
            onChange={(fiber) => setGoals({ ...goals, fiber })}
          />
        </View>
      )}
      {edited && (
        <Pressable accessibilityRole="button" onPress={() => setGoals(breakdown.goals)} hitSlop={8}>
          <Text variant="label" color="calories">
            ↺ Reset to recommended
          </Text>
        </Pressable>
      )}

      <Text variant="caption" color="textSecondary">
        You burn about {breakdown.maintenance} kcal a day ({breakdown.bmr} at rest × activity){adjustment}
        {breakdown.floorKcal ? `, raised to the ${breakdown.floorKcal} kcal safe minimum` : ''}. Protein is set for your{' '}
        {hasTargetWeight(draft.goal) ? 'target weight' : 'goal'}, fat is 25% of calories, carbs make up the rest, and
        fiber is 14 g per 1000 kcal. You can change these any time in Settings.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  paceStepper: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  intro: {
    flexGrow: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Spacing.four,
    justifyContent: 'space-between',
    gap: Spacing.four,
  },
  brand: { flexDirection: 'row', alignItems: 'center' },
  heroArea: { alignItems: 'center' },
  bottom: { gap: Spacing.four },
  headline: { gap: Spacing.two },
  bigTitle: {
    fontSize: 38,
    lineHeight: 42,
    fontWeight: '800',
    letterSpacing: -1,
  },
  cta: { gap: Spacing.three },
  tileRow: { flexDirection: 'row', gap: Spacing.two },
  card: { borderRadius: Radius.lg, borderWidth: 1, padding: Spacing.three, gap: Spacing.three },
  paceRow: { flexDirection: 'row', gap: 6 },
  pacePill: { flex: 1, alignItems: 'center', paddingVertical: Spacing.two + 2, borderRadius: Radius.md, gap: 1 },
  planCard: { gap: Spacing.three + 4 },
  planHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  planCalories: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  flameBadge: { width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  planKcal: { fontSize: 44, lineHeight: 48, fontWeight: '800', letterSpacing: -1.5 },
  macroGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  macroTile: { flexBasis: '47%', flexGrow: 1, padding: Spacing.three - 4, borderRadius: Radius.md, gap: 2 },
  macroBar: { width: 22, height: 4, borderRadius: 2, marginBottom: Spacing.one },
});
