import * as Haptics from 'expo-haptics';
import { useEffect, useMemo } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';

import { Text } from './ui';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useApp, type Celebration } from '@/store/app-store';

const PARTICLES = 28;
const EMOJI = ['🔥', '✨', '💪', '🎉', '⭐️'];

/** Deterministic jitter so renders stay pure. */
function jitter(index: number, salt: number) {
  const x = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function Particle({ index, colors }: { index: number; colors: string[] }) {
  const progress = useSharedValue(0);
  const angle = (index / PARTICLES) * Math.PI * 2 + jitter(index, 1) * 0.4;
  const distance = 120 + jitter(index, 2) * 110;
  const size = 8 + jitter(index, 3) * 8;
  const color = colors[index % colors.length];

  useEffect(() => {
    progress.value = withDelay(index * 8, withTiming(1, { duration: 1100, easing: Easing.out(Easing.cubic) }));
  }, [index, progress]);

  const style = useAnimatedStyle(() => ({
    opacity: 1 - progress.value * progress.value,
    transform: [
      { translateX: Math.cos(angle) * distance * progress.value },
      { translateY: Math.sin(angle) * distance * progress.value + 80 * progress.value * progress.value },
      { rotate: `${progress.value * 360}deg` },
      { scale: 1 - progress.value * 0.4 },
    ],
  }));

  return (
    <Animated.View
      style={[styles.particle, { width: size, height: size, borderRadius: index % 3 === 0 ? size / 2 : 2, backgroundColor: color }, style]}
    />
  );
}

function headline(c: Celebration) {
  if (c.streakMilestone) return { emoji: '🔥', title: `${c.streak}-day streak!`, sub: 'You’re building a real habit.' };
  if (c.calorieGoalHit) return { emoji: '🎯', title: 'Calorie goal hit!', sub: 'Right on target today.' };
  if (c.proteinGoalHit) return { emoji: '💪', title: 'Protein goal crushed!', sub: 'Your muscles thank you.' };
  return { emoji: EMOJI[c.id % EMOJI.length], title: `+${Math.round(c.calories)} kcal logged`, sub: c.name };
}

export function CelebrationOverlay() {
  const { celebration, dismissCelebration } = useApp();
  const theme = useTheme();
  const colors = useMemo(() => [theme.calories, theme.protein, theme.carbs, theme.fat, theme.success], [theme]);
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (!celebration) return;
    if (Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
    pulse.value = 0.6;
    pulse.value = withSpring(1, { damping: 8, stiffness: 160 });
    const big = celebration.streakMilestone || celebration.calorieGoalHit || celebration.proteinGoalHit;
    const timer = setTimeout(dismissCelebration, big ? 3200 : 2200);
    return () => clearTimeout(timer);
  }, [celebration, dismissCelebration, pulse]);

  const emojiStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));

  if (!celebration) return null;
  const h = headline(celebration);
  const extra = [
    celebration.streak > 0 && !celebration.streakMilestone ? `🔥 ${celebration.streak}-day streak` : null,
    celebration.calorieGoalHit && celebration.streakMilestone ? '🎯 Calorie goal hit' : null,
    celebration.proteinGoalHit && (celebration.streakMilestone || celebration.calorieGoalHit) ? '💪 Protein goal hit' : null,
  ].filter(Boolean);

  return (
    <Animated.View
      key={celebration.id}
      entering={FadeIn.duration(150)}
      exiting={FadeOut.duration(250)}
      style={[StyleSheet.absoluteFill, styles.backdrop]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={dismissCelebration} accessibilityLabel="Dismiss" />
      <View pointerEvents="none" style={styles.center}>
        {Array.from({ length: PARTICLES }, (_, i) => (
          <Particle key={i} index={i} colors={colors} />
        ))}
        <Animated.View entering={ZoomIn.springify().damping(12)} style={[styles.card, { backgroundColor: theme.card }]}>
          <Animated.Text style={[styles.emoji, emojiStyle]}>{h.emoji}</Animated.Text>
          <Text variant="title" style={{ textAlign: 'center' }}>
            {h.title}
          </Text>
          <Text color="textSecondary" style={{ textAlign: 'center' }} numberOfLines={2}>
            {h.sub}
          </Text>
          {extra.map((line) => (
            <Text key={line as string} variant="label" style={{ textAlign: 'center' }}>
              {line}
            </Text>
          ))}
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: 'rgba(0,0,0,0.45)', zIndex: 100 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  particle: { position: 'absolute' },
  card: {
    width: 280,
    borderRadius: Radius.lg,
    padding: Spacing.four,
    gap: Spacing.two,
    alignItems: 'center',
  },
  emoji: { fontSize: 64, lineHeight: 76 },
});
