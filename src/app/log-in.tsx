import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AuthField, AuthLayout, AuthNotice, isValidEmail } from '@/components/auth';
import { PrimaryCta } from '@/components/onboarding';
import { Icon } from '@/components/icon';
import { Button, Text } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { authErrorMessage, authRedirectUrl, supabase, supabaseConfigured, supabaseSetupProblem } from '@/lib/supabase';
import { introSeen } from '@/lib/intro-seen';
import { rememberedEmail, rememberMe, saveRememberChoice } from '@/lib/remember';

export default function LogInScreen() {
  const theme = useTheme();
  const [email, setEmail] = useState(rememberedEmail);
  const [remember, setRemember] = useState(rememberMe);
  const [password, setPassword] = useState('');
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const unconfirmed = error?.startsWith('Please confirm your email');

  const emailError = touched && !isValidEmail(email) ? 'Enter a valid email address.' : null;
  const passwordError = touched && !password ? 'Enter your password.' : null;

  const submit = async () => {
    setTouched(true);
    setError(null);
    setNotice(null);
    if (!supabase || !isValidEmail(email) || !password) return;
    setBusy(true);
    try {
      const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (err) throw err;
      saveRememberChoice(remember, email.trim());
      // The auth guard takes over once the session exists.
    } catch (e) {
      setError(authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    if (!supabase) return;
    const { error: err } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim(),
      options: { emailRedirectTo: authRedirectUrl() },
    });
    if (err) setError(authErrorMessage(err));
    else {
      setError(null);
      setNotice(`We sent a new confirmation link to ${email.trim()}.`);
    }
  };

  // A fresh launch always opens on the intro first.
  if (!introSeen()) return <Redirect href="/intro" />;

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Log in to keep tracking your meals."
      footer={
        <>
          <View style={styles.divider}>
            <View style={[styles.line, { backgroundColor: theme.border }]} />
            <Text variant="caption" color="textSecondary">
              New to CalTracker?
            </Text>
            <View style={[styles.line, { backgroundColor: theme.border }]} />
          </View>
          <Button
            title="Create an account"
            variant="secondary"
            onPress={() => router.push('/sign-up')}
            style={styles.signUp}
          />
        </>
      }>
      {!supabaseConfigured && <AuthNotice tone="error">Log-in isn’t set up yet: {supabaseSetupProblem}</AuthNotice>}
      <AuthField
        label="Email"
        icon="mail"
        value={email}
        onChangeText={setEmail}
        placeholder="you@example.com"
        autoComplete="email"
        error={emailError}
      />
      <AuthField
        label="Password"
        icon="lock"
        value={password}
        onChangeText={setPassword}
        placeholder="Your password"
        secure
        autoComplete="password"
        error={passwordError}
        onSubmitEditing={submit}
      />
      <View style={styles.options}>
        <Pressable
          accessibilityRole="checkbox"
          aria-checked={remember}
          accessibilityHint="Stay logged in and keep your email filled in next time"
          hitSlop={8}
          onPress={() => setRemember((r) => !r)}
          style={styles.remember}>
          <View
            style={[
              styles.box,
              remember
                ? { backgroundColor: theme.primary, borderColor: theme.primary }
                : { backgroundColor: theme.card, borderColor: theme.border },
            ]}>
            {remember && <Icon name="check" size={14} color={theme.onPrimary} />}
          </View>
          <Text variant="label">Remember me</Text>
        </Pressable>
        <Pressable
          accessibilityRole="link"
          hitSlop={8}
          onPress={() => router.push({ pathname: '/forgot-password', params: email ? { email: email.trim() } : {} })}>
          <Text variant="label" color="calories">
            Forgot password?
          </Text>
        </Pressable>
      </View>
      {error && <AuthNotice tone="error">{error}</AuthNotice>}
      {unconfirmed && isValidEmail(email) && (
        <Pressable accessibilityRole="button" onPress={resend} hitSlop={8}>
          <Text variant="label" color="calories">
            Resend confirmation email
          </Text>
        </Pressable>
      )}
      {notice && <AuthNotice tone="success">{notice}</AuthNotice>}
      <PrimaryCta title={busy ? 'Logging in…' : 'Log in'} disabled={busy || !supabaseConfigured} onPress={submit} />
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  options: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: -4 },
  remember: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  box: { width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  divider: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, alignSelf: 'stretch' },
  line: { flex: 1, height: StyleSheet.hairlineWidth },
  signUp: { alignSelf: 'stretch' },
});
