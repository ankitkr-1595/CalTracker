import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from './icon';
import { Text } from './ui';

import { MaxContentWidth, Radius, Spacing, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Panel that slides over the screen from the bottom; tap outside to close. */
export function BottomSheet({
  visible,
  onClose,
  title,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" style={styles.backdrop} onPress={onClose} />
      <View
        style={[
          styles.sheet,
          { backgroundColor: theme.card, paddingBottom: insets.bottom + Spacing.three, borderColor: theme.border },
        ]}>
        <View style={[styles.handle, { backgroundColor: theme.border }]} />
        {title && (
          <Text variant="heading" style={styles.title}>
            {title}
          </Text>
        )}
        {children}
      </View>
    </Modal>
  );
}

/** A full-width tappable row inside a sheet. */
export function SheetRow({
  label,
  detail,
  icon,
  color = 'text',
  selected,
  onPress,
  accessibilityRole = 'button',
}: {
  label: string;
  detail?: string;
  icon?: IconName;
  color?: ThemeColor;
  selected?: boolean;
  onPress: () => void;
  accessibilityRole?: 'button' | 'radio';
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole={accessibilityRole}
      accessibilityState={accessibilityRole === 'radio' ? { selected } : undefined}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: theme.cardMuted }]}>
      {icon && <Icon name={icon} size={20} color={theme[color]} />}
      <Text variant="body" color={color} style={{ flex: 1, fontWeight: selected ? '700' : '600' }}>
        {label}
      </Text>
      {detail && (
        <Text variant="label" color="textSecondary">
          {detail}
        </Text>
      )}
      {selected !== undefined && (
        <View style={{ width: 22, alignItems: 'flex-end' }}>
          {selected && <Icon name="check" size={18} color={theme.calories} />}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    maxWidth: MaxContentWidth,
    marginHorizontal: 'auto',
    paddingTop: Spacing.two,
    gap: Spacing.two,
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  handle: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: Spacing.two },
  title: { paddingHorizontal: Spacing.three },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three - 2,
  },
});
