import { useState } from 'react';

import { AuthField, AuthLayout, AuthNotice, MIN_PASSWORD } from '@/components/auth';
import { PrimaryCta } from '@/components/onboarding';
import { authErrorMessage, supabase } from '@/lib/supabase';
import { useAuth } from '@/store/auth';

/** Reached from a password-reset email: the link signed the user in, now they choose a new password. */
export default function ResetPasswordScreen() {
  const { session, setRecovering } = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const passwordError = touched && password.length < MIN_PASSWORD ? `Use at least ${MIN_PASSWORD} characters.` : null;
  const confirmError = touched && confirm !== password ? 'Passwords don’t match.' : null;

  const submit = async () => {
    setTouched(true);
    setError(null);
    if (!supabase || password.length < MIN_PASSWORD || confirm !== password) return;
    setBusy(true);
    try {
      const { error: err } = await supabase.auth.updateUser({ password });
      if (err) throw err;
      // Leaving recovery mode lets the auth guard continue into the app.
      setRecovering(false);
    } catch (e) {
      setError(authErrorMessage(e));
      setBusy(false);
    }
  };

  const cancel = async () => {
    setRecovering(false);
    await supabase?.auth.signOut();
  };

  return (
    <AuthLayout
      onBack={cancel}
      title="Set a new password"
      subtitle={session?.user.email ? `For ${session.user.email}` : 'Choose a new password for your account.'}>
      <AuthField
        label="New password"
        icon="lock"
        value={password}
        onChangeText={setPassword}
        placeholder="New password"
        secure
        autoComplete="new-password"
        error={passwordError}
        hint={`At least ${MIN_PASSWORD} characters.`}
        autoFocus
      />
      <AuthField
        label="Confirm password"
        icon="lock"
        value={confirm}
        onChangeText={setConfirm}
        placeholder="Type it again"
        secure
        autoComplete="new-password"
        error={confirmError}
        onSubmitEditing={submit}
      />
      {error && <AuthNotice tone="error">{error}</AuthNotice>}
      <PrimaryCta title={busy ? 'Saving…' : 'Save new password'} disabled={busy} onPress={submit} />
    </AuthLayout>
  );
}
