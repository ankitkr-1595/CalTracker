import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { rememberMe } from '@/lib/remember';
import { storedSession, supabase } from '@/lib/supabase';

type AuthState = {
  session: Session | null;
  /** True until the stored session has been read. */
  loading: boolean;
  /** Signed in from a password-reset link; the user must set a new password first. */
  recovering: boolean;
  setRecovering: (value: boolean) => void;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(!!supabase);
  const [recovering, setRecovering] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    (async () => {
      try {
        // An expired login is refreshed over the network; on a slow or offline phone that
        // could hold the splash for a long time. Wait at most 3 s, then carry on with the
        // stored session (the app's data is on the device) and let the refresh finish later.
        const stored = storedSession();
        const { data } = await Promise.race([
          client.auth.getSession(),
          new Promise<{ data: { session: Session | null } }>((resolve) =>
            setTimeout(() => resolve({ data: { session: stored } }), 3000),
          ),
        ]);
        // "Remember me" was off at log in: this launch starts signed out.
        if (data.session && !rememberMe()) {
          await client.auth.signOut({ scope: 'local' });
          setSession(null);
        } else {
          setSession(data.session);
        }
      } finally {
        setLoading(false);
      }
    })();
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next);
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
      if (event === 'SIGNED_OUT') setRecovering(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return (
    <AuthContext.Provider value={{ session, loading, recovering, setRecovering }}>{children}</AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
