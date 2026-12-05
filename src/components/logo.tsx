import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { Text } from './ui';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

// Ring geometry inside the 64×64 tile.
const CX = 32;
const CY = 36.5;
const R = 16.5;
const CIRCUMFERENCE = 2 * Math.PI * R;
const PROGRESS = 0.76;

/**
 * App mark: a progress ring shaped like an apple, with a leaf for fresh food
 * and a lens dot for photo logging, on the brand's orange-to-pink tile.
 */
export function LogoMark({ size = 32 }: { size?: number }) {
  const theme = useTheme();
  // Unique per instance so several logos on one web page don't share a gradient id.
  const gradientId = `logo-gradient-${useId().replace(/:/g, '')}`;
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" accessibilityLabel="CalTracker logo">
      <Defs>
        <LinearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={theme.calories} />
          <Stop offset="1" stopColor={theme.protein} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="64" height="64" rx="18" fill={`url(#${gradientId})`} />

      {/* Ring track, then the filled arc from 12 o'clock clockwise. */}
      <Circle cx={CX} cy={CY} r={R} stroke="#fff" strokeOpacity={0.3} strokeWidth={6.5} fill="none" />
      <Circle
        cx={CX}
        cy={CY}
        r={R}
        stroke="#fff"
        strokeWidth={6.5}
        strokeLinecap="round"
        fill="none"
        strokeDasharray={`${CIRCUMFERENCE * PROGRESS} ${CIRCUMFERENCE}`}
        transform={`rotate(-90 ${CX} ${CY})`}
      />

      {/* Leaf sprouting from the top of the ring. */}
      <Path d="M33 20 C31 12.5 37.5 8 45.5 9 C45.5 15.5 40 21 33 20 Z" fill="#fff" />

      {/* Lens dot. */}
      <Circle cx={CX} cy={CY} r={5} fill="#fff" />
    </Svg>
  );
}

/** Mark plus "CalTracker" wordmark, for headers. */
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <View style={styles.row} accessibilityRole="header" accessibilityLabel="CalTracker">
      <LogoMark size={size} />
      <Text variant="heading" style={[styles.word, { fontSize: size * 0.62, lineHeight: size * 0.8 }]}>
        Cal
        <Text variant="heading" color="calories" style={[styles.word, { fontSize: size * 0.62, lineHeight: size * 0.8 }]}>
          Tracker
        </Text>
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  word: { fontWeight: '800', letterSpacing: -0.4 },
});
