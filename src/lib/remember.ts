import { authStorage } from './supabase-storage';

// Only the preference and the email are kept. The password is never stored by
// the app: the device's or browser's password manager offers to save it.
const REMEMBER_KEY = 'caltracker.rememberMe';
const EMAIL_KEY = 'caltracker.lastEmail';

/** Whether to stay signed in across app launches. Defaults to yes. */
export const rememberMe = () => authStorage.getItem(REMEMBER_KEY) !== '0';

/** Email to prefill on Log in, if the user chose to be remembered. */
export const rememberedEmail = () => (rememberMe() ? (authStorage.getItem(EMAIL_KEY) ?? '') : '');

/** Saves the choice made on Log in; forgetting also clears the saved email. */
export function saveRememberChoice(remember: boolean, email: string) {
  authStorage.setItem(REMEMBER_KEY, remember ? '1' : '0');
  if (remember) authStorage.setItem(EMAIL_KEY, email);
  else authStorage.removeItem(EMAIL_KEY);
}
