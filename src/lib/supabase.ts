import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import { AppState, Platform } from 'react-native';

import { authStorage } from './supabase-storage';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
const urlValid = !!url && /^https?:\/\/[^\s/]+\/?$/.test(url);

/** Why sign-in can't work yet, or null when Supabase is set up. */
export const supabaseSetupProblem: string | null =
  !url || !publishableKey
    ? 'add your Supabase URL and key to .env.'
    : !urlValid
      ? 'EXPO_PUBLIC_SUPABASE_URL in .env should look like https://abcd1234.supabase.co (no quotes or extra path).'
      : null;

/** False until a valid EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY are set in .env. */
export const supabaseConfigured = supabaseSetupProblem === null;

/** Supabase client, or null when the project isn't configured yet. */
export const supabase: SupabaseClient | null = supabaseConfigured
  ? createClient(url!, publishableKey!, {
      auth: {
        storage: authStorage,
        autoRefreshToken: true,
        persistSession: true,
        // Links from auth emails are handled by the /auth/callback screen.
        detectSessionInUrl: false,
      },
    })
  : null;

// Refresh the session only while the app is in the foreground.
if (supabase && Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

/** The saved session as it sits in storage, without refreshing it. */
export function storedSession(): Session | null {
  if (!url || !urlValid) return null;
  try {
    // supabase-js's default key: sb-<project ref>-auth-token
    const key = `sb-${new URL(url).hostname.split('.')[0]}-auth-token`;
    const raw = authStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

/** Where links in confirmation and password-reset emails send the user back into the app. */
export const authRedirectUrl = () => Linking.createURL('auth/callback');

/** Friendlier wording for common Supabase auth errors. */
export function authErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error ?? '');
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials')) return 'Email or password is incorrect.';
  if (m.includes('email not confirmed')) return 'Please confirm your email first. Check your inbox for the link.';
  if (m.includes('already registered')) return 'An account with this email already exists. Log in instead.';
  if (m.includes('rate limit') || m.includes('security purposes'))
    return 'Too many attempts. Please wait a minute and try again.';
  if (m.includes('network') || m.includes('fetch')) return 'Could not reach the server. Check your connection.';
  return message || 'Something went wrong. Please try again.';
}
