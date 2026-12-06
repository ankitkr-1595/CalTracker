import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { CelebrationOverlay } from '@/components/celebration';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { AppStoreProvider, useApp } from '@/store/app-store';
import { markIntroSeen } from '@/lib/intro-seen';
import { AuthProvider, useAuth } from '@/store/auth';

SplashScreen.preventAutoHideAsync();

/**
 * Screens anyone may open. Every other screen needs a login, including ones added later
 * and not yet listed in a guard below (default-deny). Data is also protected server-side by RLS.
 */
const PUBLIC_ROUTES = new Set(['intro', 'log-in', 'sign-up', 'forgot-password', 'auth', '+not-found']);

function RootStack() {
  const { hydrated } = useApp();
  const { session, loading, recovering } = useAuth();
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const segments = useSegments();
  const top = segments[0] as string | undefined;
  const blocked = !loading && !session && top !== undefined && !PUBLIC_ROUTES.has(top);

  useEffect(() => {
    if (blocked) router.replace('/intro');
  }, [blocked]);

  useEffect(() => {
    if (!hydrated || loading) return;
    SplashScreen.hideAsync();
    // Signed in at launch: no intro this time, so a later log out lands on Log in.
    if (session) markIntroSeen();
    // Only the launch state matters, not later session changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, loading]);

  if (!hydrated || loading || blocked) return null;

  const signedIn = !!session;

  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...base,
    colors: { ...base.colors, background: Colors[scheme].background, card: Colors[scheme].card },
  };

  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style="auto" />
      <View style={{ flex: 1 }}>
        <Stack screenOptions={{ headerShown: false }}>
          {/* The app itself: only once signed in (and not mid password reset). */}
          <Stack.Protected guard={signedIn && !recovering}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="welcome" options={{ animation: 'fade', gestureEnabled: false }} />
            <Stack.Screen name="capture" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
            <Stack.Screen name="review" options={{ presentation: 'modal' }} />
            <Stack.Screen name="settings" />
          </Stack.Protected>
          {/* Signed out: the intro on launch, then log-in (also where log out lands). */}
          <Stack.Protected guard={!signedIn}>
            <Stack.Screen name="intro" options={{ animation: 'fade' }} />
            <Stack.Screen name="log-in" />
            <Stack.Screen name="sign-up" />
            <Stack.Screen name="forgot-password" />
          </Stack.Protected>
          {/* Opened from a password-reset email. */}
          <Stack.Protected guard={signedIn && recovering}>
            <Stack.Screen name="reset-password" options={{ gestureEnabled: false }} />
          </Stack.Protected>
          <Stack.Screen name="auth/callback" options={{ animation: 'fade' }} />
        </Stack>
        <CelebrationOverlay />
      </View>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      {/* Auth first: the app store loads the signed-in account's data. */}
      <AuthProvider>
        <AppStoreProvider>
          <RootStack />
        </AppStoreProvider>
      </AuthProvider>
    </GestureHandlerRootView>
  );
}
