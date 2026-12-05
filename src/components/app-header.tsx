import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Logo } from './logo';
import { IconButton } from './ui';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Top bar for the main tabs: app logo on the left, profile & settings on the right. */
export function AppHeader() {
  const theme = useTheme();
  return (
    <View style={styles.bar}>
      <Logo size={30} />
      <IconButton
        icon="profile"
        label="Profile and settings"
        size={40}
        background={theme.card}
        onPress={() => router.push('/settings')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing.one },
});
