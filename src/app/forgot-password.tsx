import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { AuthField, AuthLayout, AuthNotice, AuthSwitch, isValidEmail } from '@/components/auth';
import { PrimaryCta } from '@/components/onboarding';
import { authErrorMessage, authRedirectUrl, supabase, supabaseConfigured } from '@/lib/supabase';

export default function ForgotPasswordScreen() {
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(params.email ?? '');
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/log-in'));
  const emailError = touched && !isValidEmail(email) ? 'Enter a valid email address.' : null;

  const submit = async () => {
    setTouched(true);
    setError(null);
    if (!supabase || !isValidEmail(email)) return;
    setBusy(true);
    try {
      const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: authRedirectUrl(),
      });
      if (err) throw err;
      setSentTo(email.trim());
    } catch (e) {
      setError(authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (sentTo) {
    return (
      <AuthLayout
        onBack={back}
        title="Check your email"
        subtitle={`If an account exists for ${sentTo}, we’ve sent a link to reset your password. Open it on this device.`}
        footer={<AuthSwitch prompt="Remembered it?" action="Log in" onPress={() => router.replace('/log-in')} />}>
        <AuthNotice tone="info">The link expires after a while. Didn’t get it? Check spam or send it again.</AuthNotice>
        <PrimaryCta title="Send again" onPress={() => setSentTo(null)} />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      onBack={back}
      title="Forgot password?"
      subtitle="Enter the email you signed up with and we’ll send you a link to reset it."
      footer={<AuthSwitch prompt="Remembered it?" action="Log in" onPress={() => router.replace('/log-in')} />}>
      <AuthField
        label="Email"
        icon="mail"
        value={email}
        onChangeText={setEmail}
        placeholder="you@example.com"
        autoComplete="email"
        error={emailError}
        onSubmitEditing={submit}
        autoFocus={!email}
      />
      {error && <AuthNotice tone="error">{error}</AuthNotice>}
      <PrimaryCta
        title={busy ? 'Sending…' : 'Send reset link'}
        disabled={busy || !supabaseConfigured}
        onPress={submit}
      />
    </AuthLayout>
  );
}
