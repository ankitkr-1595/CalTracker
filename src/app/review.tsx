import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, TextInput, View, type TextStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { MeasureCard, PrimaryCta } from '@/components/onboarding';
import { BottomSheet, SheetRow } from '@/components/sheet';
import { NumberStepper } from '@/components/stepper';
import { Button, Card, Chip, IconButton, Text } from '@/components/ui';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { analyzeFoodPhoto, analyzeFoodText } from '@/lib/analyze';
import {
  addDays,
  formatDayLabel,
  fromDateKey,
  isLoggableDateKey,
  mealTypeForNow,
  toDateKey,
  todayKey,
} from '@/lib/date';
import { deleteImage, persistImage } from '@/lib/images';
import { MEAL_TYPES, type FoodAnalysis, type FoodItem, type Macros, type MealType, type Serving } from '@/lib/types';
import { useApp } from '@/store/app-store';

/** `grams` is the weight eaten; 0 means not given. */
type Form = Macros & { name: string; mealType: MealType; date: string; grams: number };

/** Nutrition for a known weight; changing the weight scales from this. */
type Reference = { grams: number; macros: Macros };

const MAX_GRAMS = 5000;

/** Units for the amount asked before a manual estimate. */
const AMOUNT_UNITS = [
  { key: 'g', name: 'Grams', label: 'g', plural: 'g', start: 100, step: 10, max: MAX_GRAMS },
  { key: 'ml', name: 'Millilitres', label: 'ml', plural: 'ml', start: 250, step: 10, max: MAX_GRAMS },
  { key: 'piece', name: 'Pieces', label: 'piece', plural: 'pieces', start: 1, step: 1, max: 50 },
  { key: 'slice', name: 'Slices', label: 'slice', plural: 'slices', start: 1, step: 1, max: 50 },
  { key: 'cup', name: 'Cups', label: 'cup', plural: 'cups', start: 1, step: 1, max: 20 },
  { key: 'bowl', name: 'Bowls', label: 'bowl', plural: 'bowls', start: 1, step: 1, max: 20 },
  { key: 'tbsp', name: 'Tablespoons', label: 'tbsp', plural: 'tbsp', start: 1, step: 1, max: 50 },
] as const;
type AmountUnit = (typeof AMOUNT_UNITS)[number]['key'];
const unitInfo = (key: AmountUnit) => AMOUNT_UNITS.find((u) => u.key === key)!;
const formatAmount = (amount: number, unit: AmountUnit) => {
  const u = unitInfo(unit);
  return u.key === 'g' || u.key === 'ml' ? `${amount} ${u.label}` : `${amount} ${amount === 1 ? u.label : u.plural}`;
};

/** Rescales an estimate to an exact total weight; item weights still add up exactly. */
function scaleAnalysisTo(result: FoodAnalysis, grams: number): FoodAnalysis {
  if (result.grams <= 0 || grams <= 0 || result.grams === grams) return result;
  const factor = grams / result.grams;
  const itemBase = result.items.map((i) => ({ name: i.name, portion: i.portion, grams: i.grams, macros: macrosOf(i) }));
  const itemGrams = distribute(itemBase, grams);
  return {
    ...result,
    ...scaleMacros(macrosOf(result), factor),
    grams,
    items: result.items.map((i, k) => ({ ...i, ...scaleMacros(macrosOf(i), factor), grams: itemGrams[k] })),
  };
}

/** A breakdown item as first estimated; edits scale from these values. */
type BaseItem = { name: string; portion: string; grams: number; macros: Macros };
type Breakdown = { base: BaseItem[]; grams: number[] };

const sumMacros = (list: Macros[]): Macros =>
  list.reduce(
    (t, m) => ({
      calories: t.calories + m.calories,
      protein: t.protein + m.protein,
      carbs: t.carbs + m.carbs,
      fat: t.fat + m.fat,
      fiber: t.fiber + m.fiber,
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 },
  );

/** An item's nutrition at a given weight (unchanged if its base weight is unknown). */
const itemMacros = (item: BaseItem, grams: number) =>
  item.grams > 0 ? scaleMacros(item.macros, grams / item.grams) : item.macros;

/** Splits a total weight across items in proportion to their base weights; the parts add up exactly. */
function distribute(base: BaseItem[], total: number): number[] {
  const baseTotal = base.reduce((t, i) => t + i.grams, 0);
  if (baseTotal <= 0) return base.map(() => 0);
  const parts = base.map((i) => Math.round((i.grams * total) / baseTotal));
  const diff = total - parts.reduce((t, g) => t + g, 0);
  if (diff !== 0) {
    const largest = parts.indexOf(Math.max(...parts));
    parts[largest] = Math.max(0, parts[largest] + diff);
  }
  return parts;
}

/**
 * Rebuilds a breakdown from saved items. Older entries have no item macros, so
 * those are shared out from the meal's totals by each item's calories.
 */
function breakdownFromEntry(entry: Macros & { items?: FoodItem[] }): Breakdown | null {
  const items = entry.items;
  if (!items?.length || items.some((i) => !i.grams)) return null;
  const totalKcal = items.reduce((t, i) => t + i.calories, 0) || 1;
  const base = items.map((i) => {
    const share = i.calories / totalKcal;
    return {
      name: i.name,
      portion: i.portion,
      grams: i.grams ?? 0,
      macros: {
        calories: i.calories,
        protein: i.protein ?? Math.round(entry.protein * share),
        carbs: i.carbs ?? Math.round(entry.carbs * share),
        fat: i.fat ?? Math.round(entry.fat * share),
        fiber: i.fiber ?? Math.round(entry.fiber * share),
      },
    };
  });
  return { base, grams: base.map((i) => i.grams) };
}

const macrosOf = ({ calories, protein, carbs, fat, fiber }: Macros): Macros => ({
  calories,
  protein,
  carbs,
  fat,
  fiber,
});

function scaleMacros(m: Macros, factor: number): Macros {
  return {
    calories: Math.round(m.calories * factor),
    protein: Math.round(m.protein * factor),
    carbs: Math.round(m.carbs * factor),
    fat: Math.round(m.fat * factor),
    fiber: Math.round(m.fiber * factor),
  };
}

function ScanningOverlay() {
  const y = useSharedValue(0);
  useEffect(() => {
    y.value = withRepeat(withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, [y]);
  const style = useAnimatedStyle(() => ({ top: `${y.value * 92}%` }));
  return (
    <View style={[StyleSheet.absoluteFill, styles.scanOverlay]}>
      <Animated.View style={[styles.scanLine, style]} />
      <View style={styles.scanLabel}>
        <Icon name="sparkles" size={16} color="#fff" />
        <Text variant="label" style={{ color: '#fff' }}>
          Analyzing your meal…
        </Text>
      </View>
    </View>
  );
}

export default function ReviewScreen() {
  const theme = useTheme();
  const params = useLocalSearchParams<{ id?: string; manual?: string; date?: string; meal?: string }>();
  const { entries, pendingPhotoUri, setPendingPhotoUri, addEntry, updateEntry, deleteEntry } = useApp();
  const existing = params.id ? entries.find((e) => e.id === params.id) : undefined;
  // Captured once so clearing the pending photo later doesn't blank the screen.
  const [photoUri] = useState(() => (existing || params.manual ? null : pendingPhotoUri));
  // The saved thumbnail is made in the background while the AI works, so Log meal is instant.
  const [thumbnail] = useState(() =>
    photoUri ? persistImage(photoUri).catch(() => undefined) : Promise.resolve(undefined),
  );
  const thumbnailSaved = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      // Closed without logging: remove the thumbnail made in advance. Deferred so a
      // development-mode remount (which runs this cleanup and re-mounts) keeps it.
      setTimeout(() => {
        if (!mounted.current && !thumbnailSaved.current) thumbnail.then(deleteImage);
      }, 0);
    };
  }, [thumbnail]);
  const isNew = !existing;

  const [form, setForm] = useState<Form>(() =>
    existing
      ? {
          name: existing.name,
          mealType: existing.mealType,
          date: existing.date,
          grams: existing.grams ?? 0,
          ...macrosOf(existing),
        }
      : {
          name: '',
          mealType: (MEAL_TYPES as string[]).includes(params.meal ?? '') ? (params.meal as MealType) : mealTypeForNow(),
          date: isLoggableDateKey(params.date) ? params.date : todayKey(),
          grams: 0,
          calories: 0,
          protein: 0,
          carbs: 0,
          fat: 0,
          fiber: 0,
        },
  );
  const [reference, setReference] = useState<Reference | null>(() =>
    existing?.grams ? { grams: existing.grams, macros: macrosOf(existing) } : null,
  );
  const [servings, setServings] = useState<Serving[]>([]);
  const [breakdown, setBreakdown] = useState<Breakdown | null>(() => (existing ? breakdownFromEntry(existing) : null));
  const [estimating, setEstimating] = useState(false);
  const [estimateError, setEstimateError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<FoodAnalysis | null>(null);
  /** The estimate was reused from the device's saved estimates (no AI used). */
  const [fromCache, setFromCache] = useState(false);
  /** Skip the saved estimate on the next photo analysis (Re-estimate). */
  const freshPhoto = useRef(false);
  const [status, setStatus] = useState<'idle' | 'analyzing' | 'error'>(photoUri ? 'analyzing' : 'idle');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [nameFocused, setNameFocused] = useState(false);
  const [showWhen, setShowWhen] = useState(false);
  // Manual entries start with the editors open since there's nothing to review yet.
  const [editNutrition, setEditNutrition] = useState(false);
  // Manual meals ask what and how much first, then estimate; details show after that.
  const [askAmount, setAskAmount] = useState(() => !existing && !!params.manual);
  const savedQuantity =
    existing?.quantity && AMOUNT_UNITS.some((u) => u.key === existing.quantity?.unit)
      ? { amount: existing.quantity.amount, unit: existing.quantity.unit as AmountUnit }
      : null;
  const [amount, setAmount] = useState(savedQuantity?.amount ?? 100);
  const [unit, setUnit] = useState<AmountUnit>(savedQuantity?.unit ?? 'g');
  // The quantity the nutrition was estimated for. While set, it defines the portion,
  // so the screen hides the separate portion and weight controls.
  const [quantity, setQuantity] = useState<{ amount: number; unit: AmountUnit } | null>(savedQuantity);
  const [openItem, setOpenItem] = useState<number | null>(null);
  const insets = useSafeAreaInsets();

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!photoUri) return;
    let cancelled = false;
    const fresh = freshPhoto.current;
    freshPhoto.current = false;
    analyzeFoodPhoto(photoUri, { fresh }).then(
      ({ analysis: result, cached }) => {
        if (cancelled) return;
        applyAnalysis(result, { pictured: true });
        setFromCache(cached);
        setForm((f) => ({ ...f, name: result.name }));
        setStatus('idle');
      },
      (e: unknown) => {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : 'Analysis failed');
        setStatus('error');
      },
    );
    return () => {
      cancelled = true;
    };
  }, [photoUri, attempt]);

  /** Ignore the saved estimate and ask the AI again (the new answer replaces it). */
  const reEstimate = () => {
    setFromCache(false);
    if (photoUri) {
      freshPhoto.current = true;
      retry();
    } else {
      estimateFromName({ fresh: true });
    }
  };

  const retry = () => {
    setStatus('analyzing');
    setError(null);
    setAttempt((a) => a + 1);
  };

  /** Fills nutrition, weight and serving sizes from an AI estimate. */
  function applyAnalysis(result: FoodAnalysis, { pictured }: { pictured: boolean }) {
    const macros = macrosOf(result);
    setAnalysis(result);
    setForm((f) => ({ ...f, ...macros, grams: result.grams }));
    setReference(result.grams > 0 ? { grams: result.grams, macros } : null);
    const base = result.items.map((i) => ({
      name: i.name,
      portion: i.portion,
      grams: i.grams,
      macros: { calories: i.calories, protein: i.protein, carbs: i.carbs, fat: i.fat, fiber: i.fiber },
    }));
    setBreakdown(base.length && base.every((i) => i.grams > 0) ? { base, grams: base.map((i) => i.grams) } : null);
    const typical = result.servings.filter((sv) => sv.grams !== result.grams);
    setServings(
      pictured && result.grams > 0 ? [{ label: 'As pictured', grams: result.grams }, ...typical] : result.servings,
    );
  }

  const estimateFromName = async ({ fresh = false } = {}) => {
    const food = form.name.trim();
    if (!food || amount <= 0) return;
    setEstimating(true);
    setEstimateError(null);
    try {
      const { analysis: result, cached } = await analyzeFoodText(
        food,
        amount,
        unit,
        `${food}: ${formatAmount(amount, unit)}`,
        { fresh },
      );
      if (!result.isFood) setEstimateError('That doesn’t look like a food. Try a name like “Boiled eggs”.');
      else {
        setFromCache(cached);
        // A weight in grams is exact, so fit the estimate to it.
        applyAnalysis(unit === 'g' ? scaleAnalysisTo(result, amount) : result, { pictured: false });
        setQuantity({ amount, unit });
        setAskAmount(false);
      }
    } catch (e) {
      setEstimateError(e instanceof Error ? e.message : 'Could not estimate nutrition');
    } finally {
      setEstimating(false);
    }
  };

  /** Item weights decide the meal: total weight and nutrition are their sum. */
  const applyItemGrams = (next: Breakdown) => {
    const macros = sumMacros(next.base.map((item, i) => itemMacros(item, next.grams[i])));
    const total = next.grams.reduce((t, g) => t + g, 0);
    setBreakdown(next);
    setForm((f) => ({ ...f, ...macros, grams: total }));
    setReference(total > 0 ? { grams: total, macros } : null);
  };

  const setItemGrams = (index: number, grams: number) => {
    if (!breakdown) return;
    applyItemGrams({ ...breakdown, grams: breakdown.grams.map((g, i) => (i === index ? grams : g)) });
  };

  /**
   * A new meal weight is shared across the breakdown items when there are any;
   * otherwise it scales nutrition from the reference.
   */
  const setGrams = (grams: number) => {
    if (breakdown) {
      applyItemGrams({ ...breakdown, grams: distribute(breakdown.base, grams) });
      return;
    }
    setForm((f) => ({
      ...f,
      grams,
      ...(reference && reference.grams > 0 && grams > 0
        ? scaleMacros(reference.macros, grams / reference.grams)
        : null),
    }));
  };

  /** Typed nutrition becomes the reference for the current weight. */
  const setMacro = (patch: Partial<Macros>) => {
    const next = { ...form, ...patch };
    setForm(next);
    setReference(next.grams > 0 ? { grams: next.grams, macros: macrosOf(next) } : null);
  };

  const savedItems = (): FoodItem[] | undefined =>
    breakdown?.base.map((item, i) => ({
      name: item.name,
      portion: item.portion,
      grams: breakdown.grams[i],
      ...itemMacros(item, breakdown.grams[i]),
    })) ??
    analysis?.items.map(({ name: n, portion: p, calories, grams: g }) => ({ name: n, portion: p, calories, grams: g }));

  const close = () => {
    setPendingPhotoUri(null);
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const save = async () => {
    setSaving(true);
    try {
      const name = form.name.trim() || 'Meal';
      if (existing) {
        await updateEntry(existing.id, {
          ...form,
          name,
          grams: form.grams > 0 ? form.grams : undefined,
          quantity: quantity ?? undefined,
          ...(breakdown || analysis ? { items: savedItems() } : null),
        });
      } else {
        const imageUri = await thumbnail;
        thumbnailSaved.current = true;
        await addEntry({
          ...form,
          name,
          imageUri,
          grams: form.grams > 0 ? form.grams : undefined,
          quantity: quantity ?? undefined,
          items: savedItems(),
          source: photoUri ? 'photo' : 'manual',
        });
      }
      close();
    } finally {
      setSaving(false);
    }
  };

  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));
  const analyzing = status === 'analyzing';
  const imageUri = photoUri ?? existing?.imageUri;
  const items = analysis?.items ?? existing?.items;
  const itemTotal = breakdown ? breakdown.grams.reduce((t, g) => t + g, 0) : 0;
  const canEstimate = !photoUri && !existing?.imageUri;
  const showDetails = !askAmount;
  // Recent meal names, newest first, as one-tap suggestions.
  const recentFoods = [
    ...new Set(
      [...entries]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((e) => e.name.trim())
        .filter(Boolean),
    ),
  ];
  const changeUnit = (next: AmountUnit) => {
    setUnit(next);
    setAmount(unitInfo(next).start);
  };

  const mealLabel = form.mealType[0].toUpperCase() + form.mealType.slice(1);

  const whenPanel = showWhen && (
    <View style={[styles.panel, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <View style={styles.dateRow}>
        <IconButton
          icon="left"
          size={36}
          label="Previous day"
          onPress={() => set({ date: toDateKey(addDays(fromDateKey(form.date), -1)) })}
        />
        <Text variant="label" style={{ flex: 1, textAlign: 'center' }}>
          {formatDayLabel(form.date)}
        </Text>
        <IconButton
          icon="right"
          size={36}
          label="Next day"
          disabled={form.date >= todayKey()}
          onPress={() => set({ date: toDateKey(addDays(fromDateKey(form.date), 1)) })}
        />
      </View>
      <View style={styles.chips}>
        {MEAL_TYPES.map((m) => (
          <Chip
            key={m}
            label={m[0].toUpperCase() + m.slice(1)}
            selected={form.mealType === m}
            onPress={() => set({ mealType: m })}
          />
        ))}
      </View>
    </View>
  );

  if (canEstimate && askAmount) {
    const info = unitInfo(unit);
    const query = form.name.trim().toLowerCase();
    const suggestions = recentFoods
      .filter((f) => f.toLowerCase() !== query && (!query || f.toLowerCase().includes(query)))
      .slice(0, 6);
    return (
      <View style={{ flex: 1, backgroundColor: theme.background }}>
        <View style={[styles.stepHeader, { paddingTop: insets.top + Spacing.two }]}>
          <IconButton icon="close" label="Close" size={40} background={theme.card} onPress={close} />
          <Text variant="label" color="textSecondary">
            {existing ? 'Edit meal' : 'Add a meal'}
          </Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <View style={{ gap: Spacing.three }}>
            <Text style={[styles.question, { color: theme.text }]}>What did you eat?</Text>
            <View
              style={[
                styles.foodField,
                { backgroundColor: theme.card, borderColor: nameFocused ? theme.text : theme.border },
              ]}>
              <Icon name="food" size={20} color={theme.textSecondary} />
              <TextInput
                value={form.name}
                onChangeText={(name) => set({ name })}
                onFocus={() => setNameFocused(true)}
                onBlur={() => setNameFocused(false)}
                placeholder="e.g. Paneer butter masala"
                placeholderTextColor={theme.textSecondary}
                accessibilityLabel="Meal name"
                autoFocus={!form.name}
                returnKeyType="done"
                style={[styles.foodInput, noWebOutline, { color: theme.text }]}
              />
              {form.name.length > 0 && (
                <IconButton icon="close" label="Clear" size={28} onPress={() => set({ name: '' })} />
              )}
            </View>
            {suggestions.length > 0 && (
              <View style={styles.chips}>
                {suggestions.map((f) => (
                  <Pressable
                    key={f}
                    accessibilityRole="button"
                    accessibilityLabel={`Use ${f}`}
                    onPress={() => set({ name: f })}
                    style={[styles.suggestion, { backgroundColor: theme.cardMuted }]}>
                    <Icon name="history" size={14} color={theme.textSecondary} />
                    <Text variant="label" numberOfLines={1}>
                      {f}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
          </View>

          <View style={styles.section}>
            <Text variant="label" color="textSecondary" style={styles.sectionTitle}>
              QUANTITY
            </Text>
            <MeasureCard
              key={unit}
              label="Quantity"
              unit={amount === 1 ? info.label : info.plural}
              step={info.step}
              min={1}
              max={info.max}
              value={amount}
              onChange={setAmount}
              accessory={<UnitDropdown value={unit} onChange={changeUnit} />}
            />
          </View>

          <View style={styles.section}>
            <Text variant="label" color="textSecondary" style={styles.sectionTitle}>
              WHEN
            </Text>
            <View style={styles.metaRow}>
              <MetaPill
                icon="calendar"
                label={formatDayLabel(form.date)}
                active={showWhen}
                onPress={() => setShowWhen((v) => !v)}
              />
              <MetaPill icon="food" label={mealLabel} active={showWhen} onPress={() => setShowWhen((v) => !v)} />
            </View>
            {whenPanel}
          </View>

          {estimateError && (
            <Text variant="label" color="danger">
              {estimateError}
            </Text>
          )}
        </ScrollView>

        <View
          style={[
            styles.footer,
            styles.stepFooter,
            {
              paddingBottom: insets.bottom + Spacing.three,
              backgroundColor: theme.background,
              borderColor: theme.border,
            },
          ]}>
          <PrimaryCta
            title={
              estimating
                ? 'Estimating…'
                : form.name.trim()
                  ? `Estimate for ${formatAmount(amount, unit)}`
                  : 'Estimate calories'
            }
            disabled={!form.name.trim() || estimating}
            onPress={() => estimateFromName()}
          />
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => {
              // Values typed by hand aren't tied to a quantity, so weight stays editable.
              setQuantity(null);
              setAskAmount(false);
              setEditNutrition(true);
            }}>
            <Text variant="label" color="textSecondary" style={{ textAlign: 'center' }}>
              Skip AI · enter calories myself
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + Spacing.two }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        {imageUri ? (
          <View style={styles.photoWrap}>
            <Image source={{ uri: imageUri }} style={StyleSheet.absoluteFill} contentFit="cover" />
            {analyzing && <ScanningOverlay />}
            <View style={styles.photoTop}>
              <IconButton
                icon="close"
                label="Close"
                size={40}
                background="rgba(0,0,0,0.45)"
                color="#fff"
                onPress={close}
              />
            </View>
            {analysis?.isFood && !analyzing && (
              <View style={styles.confidence}>
                <Icon name="sparkles" size={12} color="#fff" />
                <Text variant="caption" style={{ color: '#fff' }}>
                  {fromCache ? 'Saved estimate · no AI used' : `AI estimate · ${analysis.confidence} confidence`}
                </Text>
              </View>
            )}
          </View>
        ) : (
          <View style={[styles.stepHeader, styles.inlineHeader]}>
            {canEstimate && !existing ? (
              <IconButton
                icon="left"
                label="Back"
                size={40}
                background={theme.card}
                onPress={() => setAskAmount(true)}
              />
            ) : (
              <View style={{ width: 40 }} />
            )}
            <Text variant="label" color="textSecondary">
              {existing ? 'Edit meal' : 'Add a meal'}
            </Text>
            <IconButton icon="close" label="Close" size={40} background={theme.card} onPress={close} />
          </View>
        )}

        {status === 'error' && (
          <Card style={{ borderColor: theme.danger }}>
            <Text variant="label" color="danger">
              {error}
            </Text>
            <View style={styles.rowGap}>
              <Button title="Try again" variant="secondary" onPress={retry} style={{ flex: 1 }} />
              <Button title="Enter manually" variant="ghost" onPress={() => setStatus('idle')} style={{ flex: 1 }} />
            </View>
          </Card>
        )}

        {analysis && !analysis.isFood && (
          <Card>
            <Text variant="label">We couldn&apos;t spot any food in this photo.</Text>
            <Text variant="caption" color="textSecondary">
              Retake it with the plate in frame, or enter the values yourself.
            </Text>
          </Card>
        )}

        {!analyzing && (
          <>
            {/* Name and when */}
            <View style={styles.titleBlock}>
              <View style={[styles.nameRow, { borderColor: nameFocused ? theme.text : 'transparent' }]}>
                <TextInput
                  value={form.name}
                  onChangeText={(name) => set({ name })}
                  onFocus={() => setNameFocused(true)}
                  onBlur={() => setNameFocused(false)}
                  placeholder="What did you eat?"
                  placeholderTextColor={theme.textSecondary}
                  accessibilityLabel="Meal name"
                  returnKeyType="done"
                  style={[styles.nameInput, noWebOutline, { color: theme.text }]}
                />
                <Icon name="edit" size={18} color={theme.textSecondary} />
              </View>
              <View style={styles.metaRow}>
                <MetaPill
                  icon="calendar"
                  label={formatDayLabel(form.date)}
                  active={showWhen}
                  onPress={() => setShowWhen((v) => !v)}
                />
                <MetaPill icon="food" label={mealLabel} active={showWhen} onPress={() => setShowWhen((v) => !v)} />
                {form.grams > 0 && !quantity && (
                  <Text variant="label" color="textSecondary">
                    {form.grams} g
                  </Text>
                )}
              </View>
              {whenPanel}
            </View>

            {canEstimate && !askAmount && (
              <Pressable
                accessibilityRole="button"
                onPress={() => setAskAmount(true)}
                style={[styles.estimatedFor, { backgroundColor: theme.cardMuted }]}>
                <Icon name="sparkles" size={14} color={theme.textSecondary} />
                <Text variant="caption" color="textSecondary" style={{ flex: 1 }}>
                  {quantity ? `Quantity · ${formatAmount(quantity.amount, quantity.unit)}` : 'Want an AI estimate?'}
                </Text>
                <Text variant="label" color="calories">
                  {quantity ? 'Change quantity' : 'Estimate'}
                </Text>
              </Pressable>
            )}

            {showDetails && (
              <>
                {/* Nutrition summary */}
                <Card style={styles.summary}>
                  <View style={styles.summaryTop}>
                    <View style={[styles.flameBadge, { backgroundColor: `${theme.calories}22` }]}>
                      <Icon name="flame" size={24} color={theme.calories} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.kcal, { color: theme.text }]}>{form.calories}</Text>
                      <Text variant="caption" color="textSecondary">
                        kcal
                      </Text>
                    </View>
                    <Pressable accessibilityRole="button" hitSlop={10} onPress={() => setEditNutrition((v) => !v)}>
                      <Text variant="label" color="calories">
                        {editNutrition ? 'Done' : 'Edit'}
                      </Text>
                    </Pressable>
                  </View>
                  <View style={styles.macroRow}>
                    {MACRO_KEYS.map((k) => (
                      <View key={k} style={[styles.macroTile, { backgroundColor: theme.cardMuted }]}>
                        <View style={[styles.macroDot, { backgroundColor: theme[k] }]} />
                        <Text variant="heading">
                          {form[k]}
                          <Text variant="caption" color="textSecondary">
                            {' '}
                            g
                          </Text>
                        </Text>
                        <Text variant="caption" color="textSecondary">
                          {k[0].toUpperCase() + k.slice(1)}
                        </Text>
                      </View>
                    ))}
                  </View>
                  {editNutrition && (
                    <View style={{ gap: Spacing.three }}>
                      <NumberStepper
                        label="Calories"
                        unit="kcal"
                        step={10}
                        color={theme.calories}
                        value={form.calories}
                        onChange={(calories) => setMacro({ calories })}
                      />
                      <NumberStepper
                        label="Protein"
                        unit="g"
                        step={1}
                        color={theme.protein}
                        value={form.protein}
                        onChange={(protein) => setMacro({ protein })}
                      />
                      <NumberStepper
                        label="Carbs"
                        unit="g"
                        step={1}
                        color={theme.carbs}
                        value={form.carbs}
                        onChange={(carbs) => setMacro({ carbs })}
                      />
                      <NumberStepper
                        label="Fat"
                        unit="g"
                        step={1}
                        color={theme.fat}
                        value={form.fat}
                        onChange={(fat) => setMacro({ fat })}
                      />
                      <NumberStepper
                        label="Fiber"
                        unit="g"
                        step={1}
                        color={theme.fiber}
                        value={form.fiber}
                        onChange={(fiber) => setMacro({ fiber })}
                      />
                    </View>
                  )}
                </Card>

                {/* Portion (not needed once a quantity defines it) */}
                {!quantity && (
                  <View style={styles.section}>
                    <Text variant="label" color="textSecondary" style={styles.sectionTitle}>
                      PORTION
                    </Text>
                    {servings.length > 0 && (
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.servingRow}>
                        {servings.map((sv) => {
                          const selected = form.grams === sv.grams;
                          return (
                            <Pressable
                              key={`${sv.label}-${sv.grams}`}
                              accessibilityRole="radio"
                              accessibilityState={{ selected }}
                              onPress={() => setGrams(sv.grams)}
                              style={[
                                styles.serving,
                                {
                                  backgroundColor: selected ? theme.primary : theme.card,
                                  borderColor: selected ? theme.primary : theme.border,
                                },
                              ]}>
                              <Text variant="label" style={{ color: selected ? theme.onPrimary : theme.text }}>
                                {sv.label}
                              </Text>
                              <Text
                                variant="caption"
                                style={{ color: selected ? theme.onPrimary : theme.textSecondary, opacity: 0.85 }}>
                                {sv.grams} g
                              </Text>
                            </Pressable>
                          );
                        })}
                      </ScrollView>
                    )}
                    <Card>
                      <NumberStepper
                        label="Weight"
                        unit="g"
                        step={10}
                        min={0}
                        max={MAX_GRAMS}
                        value={form.grams}
                        onChange={setGrams}
                      />
                    </Card>
                  </View>
                )}

                {/* Breakdown */}
                {breakdown ? (
                  <View style={styles.section}>
                    <View style={styles.sectionHeader}>
                      <Text variant="label" color="textSecondary" style={styles.sectionTitle}>
                        WHAT&apos;S IN IT
                      </Text>
                      {!quantity && (
                        <Text variant="caption" color="textSecondary">
                          Tap an item to adjust
                        </Text>
                      )}
                    </View>
                    <Card style={styles.list}>
                      {breakdown.base.map((item, i) => {
                        const kcal = itemMacros(item, breakdown.grams[i]).calories;
                        const open = openItem === i;
                        return (
                          <View
                            key={`${item.name}-${i}`}
                            style={[
                              styles.listItem,
                              i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: theme.border },
                            ]}>
                            <Pressable
                              disabled={!!quantity}
                              accessibilityRole={quantity ? undefined : 'button'}
                              accessibilityState={{ expanded: open }}
                              accessibilityLabel={`${item.name}, ${breakdown.grams[i]} grams, ${kcal} kcal. ${open ? 'Hide' : 'Adjust'} weight`}
                              onPress={() => setOpenItem(open ? null : i)}
                              style={styles.itemRow}>
                              <View style={{ flex: 1 }}>
                                <Text variant="label">{item.name}</Text>
                                <Text variant="caption" color="textSecondary">
                                  {/* A single-item meal is exactly the quantity entered. */}
                                  {quantity && breakdown.base.length === 1
                                    ? formatAmount(quantity.amount, quantity.unit)
                                    : item.portion}
                                </Text>
                              </View>
                              <View style={{ alignItems: 'flex-end' }}>
                                <Text variant="label">{kcal} kcal</Text>
                                {!quantity && (
                                  <Text variant="caption" color="textSecondary">
                                    {breakdown.grams[i]} g
                                  </Text>
                                )}
                              </View>
                              {!quantity && <Icon name={open ? 'up' : 'down'} size={18} color={theme.textSecondary} />}
                            </Pressable>
                            {open && !quantity && (
                              <NumberStepper
                                label="Weight"
                                a11yLabel={`${item.name} weight`}
                                unit="g"
                                step={5}
                                min={0}
                                max={MAX_GRAMS}
                                value={breakdown.grams[i]}
                                onChange={(g) => setItemGrams(i, g)}
                              />
                            )}
                          </View>
                        );
                      })}
                      <View style={[styles.itemRow, styles.totalRow, { borderColor: theme.border }]}>
                        <Text variant="label" style={{ flex: 1 }}>
                          Total
                        </Text>
                        <Text variant="label">
                          {quantity ? '' : `${itemTotal} g · `}
                          {form.calories} kcal
                        </Text>
                      </View>
                    </Card>
                  </View>
                ) : items && items.length > 0 ? (
                  <View style={styles.section}>
                    <Text variant="label" color="textSecondary" style={styles.sectionTitle}>
                      WHAT&apos;S IN IT
                    </Text>
                    <Card style={styles.list}>
                      {items.map((item, i) => (
                        <View
                          key={`${item.name}-${i}`}
                          style={[
                            styles.listItem,
                            styles.itemRow,
                            i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: theme.border },
                          ]}>
                          <View style={{ flex: 1 }}>
                            <Text variant="label">{item.name}</Text>
                            <Text variant="caption" color="textSecondary">
                              {item.portion}
                              {item.grams ? ` · ${item.grams} g` : ''}
                            </Text>
                          </View>
                          <Text variant="label">{Math.round(item.calories)} kcal</Text>
                        </View>
                      ))}
                    </Card>
                  </View>
                ) : null}

                {analysis?.notes ? (
                  <View style={styles.note}>
                    <Icon name="sparkles" size={14} color={theme.textSecondary} />
                    <Text variant="caption" color="textSecondary" style={{ flex: 1 }}>
                      {analysis.notes}
                    </Text>
                  </View>
                ) : null}

                {fromCache && isNew && (
                  <View style={styles.note}>
                    <Icon name="history" size={14} color={theme.textSecondary} />
                    <Text variant="caption" color="textSecondary" style={{ flex: 1 }}>
                      You’ve estimated this before, so we reused that result: instant, and no AI used.
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Re-estimate with AI"
                      hitSlop={8}
                      disabled={estimating || analyzing}
                      onPress={reEstimate}>
                      <Text variant="label" color="calories">
                        Re-estimate
                      </Text>
                    </Pressable>
                  </View>
                )}
              </>
            )}

            {existing && (
              <Button
                title={confirmDelete ? 'Tap again to delete' : 'Delete meal'}
                icon="trash"
                variant="ghost"
                onPress={async () => {
                  if (!confirmDelete) return setConfirmDelete(true);
                  await deleteEntry(existing.id);
                  close();
                }}
              />
            )}
          </>
        )}
      </ScrollView>

      {!analyzing && (
        <View
          style={[
            styles.footer,
            {
              paddingBottom: insets.bottom + Spacing.three,
              backgroundColor: theme.background,
              borderColor: theme.border,
            },
          ]}>
          <PrimaryCta
            title={`${existing ? 'Save changes' : 'Log meal'}${form.calories > 0 ? ` · ${form.calories} kcal` : ''}`}
            disabled={saving || (form.calories <= 0 && isNew)}
            onPress={save}
          />
        </View>
      )}
    </View>
  );
}

const MACRO_KEYS = ['protein', 'carbs', 'fat', 'fiber'] as const;

/** Compact unit pill that opens a list of units in a sheet. */
function UnitDropdown({ value, onChange }: { value: AmountUnit; onChange: (unit: AmountUnit) => void }) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const current = unitInfo(value);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Unit: ${current.name}. Change unit`}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.unitPill, { backgroundColor: theme.cardMuted, opacity: pressed ? 0.7 : 1 }]}>
        <Text variant="label">{current.name}</Text>
        <Icon name="down" size={16} color={theme.textSecondary} />
      </Pressable>
      <BottomSheet visible={open} onClose={() => setOpen(false)} title="Choose a unit">
        <View>
          {AMOUNT_UNITS.map((u) => (
            <SheetRow
              key={u.key}
              accessibilityRole="radio"
              label={u.name}
              detail={u.label}
              selected={u.key === value}
              onPress={() => {
                onChange(u.key);
                setOpen(false);
              }}
            />
          ))}
        </View>
      </BottomSheet>
    </>
  );
}

/** Small tappable pill for the day or meal type. */
function MetaPill({
  icon,
  label,
  active,
  onPress,
}: {
  icon: 'calendar' | 'food';
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, change`}
      onPress={onPress}
      style={[styles.metaPill, { backgroundColor: active ? theme.cardMuted : theme.card, borderColor: theme.border }]}>
      <Icon name={icon} size={14} color={theme.textSecondary} />
      <Text variant="label">{label}</Text>
      <Icon name="down" size={14} color={theme.textSecondary} />
    </Pressable>
  );
}

// The field's border shows focus, so drop the browser's default ring on web.
const noWebOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as TextStyle) : null;

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.five,
    gap: Spacing.four,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  photoWrap: { width: '100%', aspectRatio: 4 / 3, borderRadius: Radius.lg, overflow: 'hidden' },
  photoTop: { position: 'absolute', top: Spacing.three, right: Spacing.three },
  confidence: {
    position: 'absolute',
    left: Spacing.three,
    bottom: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: Spacing.three - 4,
    paddingVertical: 6,
    borderRadius: Radius.pill,
  },
  scanOverlay: {
    backgroundColor: 'rgba(0,0,0,0.3)',
    justifyContent: 'flex-end',
    alignItems: 'center',
    padding: Spacing.three,
  },
  scanLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: '#fff',
    shadowColor: '#fff',
    shadowOpacity: 0.9,
    shadowRadius: 12,
  },
  scanLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    backgroundColor: 'rgba(0,0,0,0.55)',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.pill,
  },
  rowGap: { flexDirection: 'row', gap: Spacing.two },
  titleBlock: { gap: Spacing.three - 4 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderBottomWidth: 1.5, paddingBottom: 2 },
  nameInput: { flex: 1, fontSize: 22, lineHeight: 28, fontWeight: '800', letterSpacing: -0.5, padding: 0 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flexWrap: 'wrap' },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.three - 4,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  panel: { gap: Spacing.three, padding: Spacing.three, borderRadius: Radius.md, borderWidth: 1 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  summary: { gap: Spacing.three },
  summaryTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  flameBadge: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  kcal: { fontSize: 36, lineHeight: 40, fontWeight: '800', letterSpacing: -1 },
  macroRow: { flexDirection: 'row', gap: Spacing.two },
  macroTile: { flex: 1, padding: Spacing.two + 2, borderRadius: Radius.sm + 2, gap: 2 },
  macroDot: { width: 8, height: 8, borderRadius: 4, marginBottom: 2 },
  section: { gap: Spacing.two + 2 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 12, letterSpacing: 0.8 },
  servingRow: { gap: Spacing.two },
  stepHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.two,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  question: { fontSize: 32, lineHeight: 38, fontWeight: '800', letterSpacing: -1 },
  foodField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two + 2,
    paddingLeft: Spacing.three,
    paddingRight: Spacing.two,
    borderRadius: Radius.md + 2,
    borderWidth: 1.5,
    minHeight: 60,
  },
  foodInput: { flex: 1, fontSize: 18, fontWeight: '600', paddingVertical: Spacing.three },
  suggestion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '100%',
    paddingHorizontal: Spacing.three - 4,
    paddingVertical: Spacing.two,
    borderRadius: Radius.pill,
  },
  stepFooter: { gap: Spacing.three },
  unitPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: Spacing.three - 4,
    paddingRight: Spacing.two,
    paddingVertical: 6,
    borderRadius: Radius.pill,
  },
  inlineHeader: { paddingHorizontal: 0, paddingBottom: 0 },
  estimatedFor: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
    borderRadius: Radius.md,
  },
  serving: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
  },
  list: { paddingVertical: Spacing.one, gap: 0 },
  listItem: { gap: Spacing.two, paddingVertical: Spacing.three - 4 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three - 4 },
  totalRow: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.three - 4, paddingBottom: Spacing.two },
  note: { flexDirection: 'row', gap: Spacing.two, alignItems: 'flex-start' },
  footer: {
    paddingTop: Spacing.three,
    paddingHorizontal: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
});
