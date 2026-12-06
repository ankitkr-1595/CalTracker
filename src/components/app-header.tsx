import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Icon } from './icon';
import { Logo } from './logo';
import { BottomSheet, SheetRow } from './sheet';
import { IconButton, Text } from './ui';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/store/auth';

/** Top bar for the main tabs: app logo on the left, profile menu (Settings, Log out) on the right. */
export function AppHeader() {
  const theme = useTheme();
  const { session } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  const openSettings = () => {
    setMenuOpen(false);
    router.push('/settings');
  };
  const logOut = async () => {
    setMenuOpen(false);
    // The auth guard sends the user back to the intro once the session ends.
    await supabase?.auth.signOut();
  };

  return (
    <View style={styles.bar}>
      <Logo size={30} />
      <IconButton
        icon="profile"
        label="Profile menu"
        size={40}
        background={theme.card}
        onPress={() => setMenuOpen(true)}
      />

      <BottomSheet visible={menuOpen} onClose={() => setMenuOpen(false)}>
        <View style={styles.account}>
          <Icon name="profile" size={40} color={theme.textSecondary} />
          <View style={{ flex: 1 }}>
            <Text variant="caption" color="textSecondary">
              Signed in as
            </Text>
            <Text variant="label" numberOfLines={1}>
              {session?.user.email ?? '—'}
            </Text>
          </View>
        </View>
        <View style={[styles.divider, { backgroundColor: theme.border }]} />
        <SheetRow label="Settings" icon="settings" onPress={openSettings} />
        <SheetRow label="Log out" icon="logout" color="danger" onPress={logOut} />
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing.one },
  account: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.two,
  },
  divider: { height: StyleSheet.hairlineWidth, marginHorizontal: Spacing.three },
});
