import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from './icon';
import { Text } from './ui';

import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Dark pill floating above the tab bar with a message and an Undo action. */
export function UndoToast({ message, onUndo }: { message: string; onUndo: () => void }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: Math.max(insets.bottom, Spacing.three) + 84 }]}>
      <Animated.View
        entering={FadeInDown.duration(220)}
        exiting={FadeOutDown.duration(180)}
        accessibilityLiveRegion="polite"
        style={[styles.toast, { backgroundColor: theme.text }]}>
        <Icon name="trash" size={16} color={theme.background} />
        <Text variant="label" numberOfLines={1} style={{ flex: 1, color: theme.background }}>
          {message}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Undo delete" hitSlop={10} onPress={onUndo}>
          <View style={styles.undo}>
            <Icon name="undo" size={16} color={theme.calories} />
            <Text variant="label" color="calories" style={{ fontWeight: '800' }}>
              Undo
            </Text>
          </View>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, paddingHorizontal: Spacing.three, alignItems: 'center' },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two + 2,
    width: '100%',
    maxWidth: MaxContentWidth - Spacing.three * 2,
    paddingLeft: Spacing.three,
    paddingRight: Spacing.three + 2,
    paddingVertical: Spacing.three - 2,
    borderRadius: Radius.pill,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  undo: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
