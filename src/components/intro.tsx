import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HERO_HEIGHT, HERO_WIDTH, HeroArt } from './hero-art';
import { Logo } from './logo';
import { PrimaryCta } from './onboarding';
import { Text } from './ui';

import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** The app's opening screen: logo, food illustration, headline and one call to action. */
export function IntroScreen({
  ctaTitle,
  onPress,
  caption,
}: {
  ctaTitle: string;
  onPress: () => void;
  caption?: string;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();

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
        { paddingTop: insets.top + Spacing.four, paddingBottom: insets.bottom + Spacing.four },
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
          <PrimaryCta title={ctaTitle} onPress={onPress} />
          {caption && (
            <Text variant="caption" color="textSecondary" style={{ textAlign: 'center' }}>
              {caption}
            </Text>
          )}
        </Animated.View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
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
  bigTitle: { fontSize: 38, lineHeight: 42, fontWeight: '800', letterSpacing: -1 },
  cta: { gap: Spacing.three },
});
