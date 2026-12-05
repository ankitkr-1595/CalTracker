import { Image } from 'expo-image';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Line } from 'react-native-svg';

import { ProgressRing } from './progress-ring';
import { Text } from './ui';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

// Photo: "Tasty Buddha Bowl with Falafel" (Dyke Road Park Cafe), Wikimedia
// Commons, CC0 public domain dedication. Cropped to the plate.
const BOWL = require('@/assets/images/hero-bowl.jpg');

export const HERO_WIDTH = 330;
export const HERO_HEIGHT = 320;
const WIDTH = HERO_WIDTH;
const HEIGHT = HERO_HEIGHT;
const PLATE = 232;
const RING = PLATE + 30;
const CX = WIDTH / 2;
const CY = 168;

/** A point on the plate photo, given as a fraction of its width and height. */
const onPlate = (x: number, y: number) => ({
  x: CX - PLATE / 2 + x * PLATE,
  y: CY - PLATE / 2 + y * PLATE,
});

type Tag = {
  name: string;
  kcal: number;
  /** Where the dot sits on the food. */
  food: { x: number; y: number };
  /** Where the leader line meets the tag. */
  anchor: { x: number; y: number };
  /** Tag box position inside the hero. */
  box: { left?: number; right?: number; top: number };
  delay: number;
};

const TAGS: Tag[] = [
  {
    name: 'Avocado',
    kcal: 160,
    food: onPlate(0.5, 0.2),
    anchor: { x: 250, y: 36 },
    box: { right: 0, top: 6 },
    delay: 0,
  },
  {
    name: 'Falafel',
    kcal: 230,
    food: onPlate(0.27, 0.44),
    anchor: { x: 52, y: 228 },
    box: { left: 0, top: 214 },
    delay: 350,
  },
  {
    name: 'Chickpeas',
    kcal: 140,
    food: onPlate(0.58, 0.8),
    anchor: { x: 248, y: 292 },
    box: { right: 0, top: 280 },
    delay: 700,
  },
];

/** Calorie tag that fades in and bobs gently; still when the user prefers reduced motion. */
function CalorieTag({ tag }: { tag: Tag }) {
  const theme = useTheme();
  const reduceMotion = useReducedMotion();
  const y = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) return;
    y.value = withDelay(
      tag.delay,
      withRepeat(withTiming(-4, { duration: 1800, easing: Easing.inOut(Easing.sin) }), -1, true),
    );
  }, [reduceMotion, tag.delay, y]);

  const animated = useAnimatedStyle(() => ({
    transform: [{ translateY: y.value }],
  }));

  return (
    <Animated.View
      entering={FadeIn.delay(600 + tag.delay).duration(500)}
      style={[styles.tag, { backgroundColor: theme.card, borderColor: theme.border }, tag.box, animated]}>
      <View style={[styles.tagDot, { backgroundColor: theme.calories }]} />
      <Text variant="caption" style={styles.tagName}>
        {tag.name}
      </Text>
      <Text variant="caption" color="textSecondary">
        {tag.kcal} kcal
      </Text>
    </Animated.View>
  );
}

/**
 * Intro hero: a real meal photo inside a calorie ring, with tags pointing at
 * each food the way the AI breaks a photo down.
 */
export function HeroArt({ scale = 1 }: { scale?: number }) {
  const theme = useTheme();

  return (
    <View
      style={{ width: WIDTH * scale, height: HEIGHT * scale }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <View style={[styles.wrap, { transform: [{ scale }], transformOrigin: 'top left' }]}>
        <View style={[styles.ring, { left: CX - RING / 2, top: CY - RING / 2 }]}>
          <ProgressRing progress={0.74} size={RING} stroke={6} color={theme.calories} trackColor={theme.track} />
        </View>

        <View style={[styles.plate, { left: CX - PLATE / 2, top: CY - PLATE / 2 }]}>
          <Image source={BOWL} style={styles.photo} contentFit="cover" transition={300} />
        </View>

        {/* Leader lines and food dots, drawn over the photo. */}
        <Animated.View entering={FadeIn.delay(600).duration(600)} style={styles.overlay}>
          <Svg width={WIDTH} height={HEIGHT}>
            {TAGS.map((t) => (
              <Line
                key={t.name}
                x1={t.food.x}
                y1={t.food.y}
                x2={t.anchor.x}
                y2={t.anchor.y}
                stroke="#fff"
                strokeWidth={1.5}
              />
            ))}
            {TAGS.map((t) => (
              <Circle
                key={t.name}
                cx={t.food.x}
                cy={t.food.y}
                r={4.5}
                fill="#fff"
                stroke={theme.calories}
                strokeWidth={2.5}
              />
            ))}
          </Svg>
        </Animated.View>

        {TAGS.map((t) => (
          <CalorieTag key={t.name} tag={t} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: WIDTH, height: HEIGHT },
  ring: { position: 'absolute' },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: WIDTH,
    height: HEIGHT,
    pointerEvents: 'none',
  },
  plate: {
    position: 'absolute',
    width: PLATE,
    height: PLATE,
    borderRadius: PLATE / 2,
    backgroundColor: '#EDE8E1',
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 12 },
    elevation: 10,
  },
  photo: { width: PLATE, height: PLATE, borderRadius: PLATE / 2 },
  tag: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one + 2,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  tagDot: { width: 6, height: 6, borderRadius: 3 },
  tagName: { fontWeight: '700' },
});
