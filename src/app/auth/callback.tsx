import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';

import { AuthLayout, AuthNotice } from '@/components/auth';
import { PrimaryCta } from '@/components/onboarding';
import { useTheme } from '@/hooks/use-theme';
import { authErrorMessage, supabase } from '@/lib/supabase';
import { useAuth } from '@/store/auth';

/** Reads `key=value` pairs from both the query string and the #fragment of a link. */
function linkParams(url: string) {
  const params = new URLSearchParams();
  const [beforeHash, hash = ''] = url.split('#');
  const query = beforeHash.split('?')[1] ?? '';
  for (const part of [query, hash]) new URLSearchParams(part).forEach((v, k) => params.set(k, v));
  return params;
}

/**
 * Landing screen for links in Supabase emails (sign-up confirmation and
 * password reset). It turns the link into a session, then the auth guard
 * routes on: into the app, or to "Set a new password" for a reset link.
 */
export default function AuthCallbackScreen() {
  const theme = useTheme();
  const { setRecovering } = useAuth();
  const linkedUrl = Linking.useLinkingURL();
  const url = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.href : linkedUrl;
  const [error, setError] = useState<string | null>(null);
  const handled = useRef(false);

  useEffect(() => {
    if (!url || handled.current || !supabase) return;
    handled.current = true;
    const params = linkParams(url);
    (async () => {
      try {
        const linkError = params.get('error_description') ?? params.get('error');
        if (linkError) throw new Error(linkError.replace(/\+/g, ' '));
        const isRecovery = params.get('type') === 'recovery';
        const code = params.get('code');
        const accessToken = params.get('access_token');
        const refreshToken = params.get('refresh_token');
        // Mark recovery first so the guard sends the user to "Set a new password".
        if (isRecovery) setRecovering(true);
        if (code) {
          const { error: err } = await supabase.auth.exchangeCodeForSession(code);
          if (err) throw err;
        } else if (accessToken && refreshToken) {
          const { error: err } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (err) throw err;
        } else {
          throw new Error('This link is incomplete or has already been used.');
        }
        router.replace(isRecovery ? '/reset-password' : '/');
      } catch (e) {
        setRecovering(false);
        setError(authErrorMessage(e));
      }
    })();
  }, [url, setRecovering]);

  if (error) {
    return (
      <AuthLayout title="Link didn’t work" subtitle="It may have expired or already been used.">
        <AuthNotice tone="error">{error}</AuthNotice>
        <PrimaryCta title="Back to log in" onPress={() => router.replace('/log-in')} />
      </AuthLayout>
    );
  }

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.background }}>
      <ActivityIndicator color={theme.calories} />
    </View>
  );
}
