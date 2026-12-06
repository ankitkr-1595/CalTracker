import { Redirect, router } from 'expo-router';
import { useState } from 'react';

import { AuthField, AuthLayout, AuthNotice, AuthSwitch, isValidEmail, MIN_PASSWORD } from '@/components/auth';
import { PrimaryCta } from '@/components/onboarding';
import { authErrorMessage, authRedirectUrl, supabase, supabaseConfigured, supabaseSetupProblem } from '@/lib/supabase';
import { introSeen } from '@/lib/intro-seen';

export default function SignUpScreen() {
  const toLogIn = () => (router.canGoBack() ? router.back() : router.replace('/log-in'));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Set when Supabase needs the email confirmed before the first sign-in.
  const [sentTo, setSentTo] = useState<string | null>(null);

  const emailError = touched && !isValidEmail(email) ? 'Enter a valid email address.' : null;
  const passwordError = touched && password.length < MIN_PASSWORD ? `Use at least ${MIN_PASSWORD} characters.` : null;

  const submit = async () => {
    setTouched(true);
    setError(null);
    if (!supabase || !isValidEmail(email) || password.length < MIN_PASSWORD) return;
    setBusy(true);
    try {
      const { data, error: err } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { emailRedirectTo: authRedirectUrl() },
      });
      if (err) throw err;
      // With email confirmation on, an existing address comes back with no identities.
      if (data.user && data.user.identities?.length === 0) {
        setError('An account with this email already exists. Log in instead.');
      } else if (!data.session) {
        setSentTo(email.trim());
      }
      // With a session, the auth guard moves straight on to setup.
    } catch (e) {
      setError(authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  // A fresh launch always opens on the intro first.
  if (!introSeen()) return <Redirect href="/intro" />;

  if (sentTo) {
    return (
      <AuthLayout
        title="Check your inbox"
        subtitle={`We sent a confirmation link to ${sentTo}. Open it on this device to finish creating your account.`}
        footer={<AuthSwitch prompt="Confirmed already?" action="Log in" onPress={toLogIn} />}>
        <AuthNotice tone="info">Didn’t get it? Check spam, or try signing up again in a minute.</AuthNotice>
        <PrimaryCta title="Use a different email" onPress={() => setSentTo(null)} />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      onBack={toLogIn}
      title="Create your account"
      subtitle="Track meals with a photo and keep your progress safe."
      footer={<AuthSwitch prompt="Already have an account?" action="Log in" onPress={toLogIn} />}>
      {!supabaseConfigured && <AuthNotice tone="error">Sign-up isn’t set up yet: {supabaseSetupProblem}</AuthNotice>}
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
        placeholder="Create a password"
        secure
        autoComplete="new-password"
        error={passwordError}
        hint={`At least ${MIN_PASSWORD} characters.`}
        onSubmitEditing={submit}
      />
      {error && <AuthNotice tone="error">{error}</AuthNotice>}
      <PrimaryCta
        title={busy ? 'Creating account…' : 'Create account'}
        disabled={busy || !supabaseConfigured}
        onPress={submit}
      />
    </AuthLayout>
  );
}
