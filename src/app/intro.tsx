import { Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';

import { IntroScreen } from '@/components/intro';
import { introSeen, markIntroSeen } from '@/lib/intro-seen';

/** Launch screen for signed-out users; Get started leads to Log in. */
export default function IntroRoute() {
  // Read once: after this launch's intro (e.g. on log out), go straight to Log in.
  const [launchOver] = useState(introSeen);
  useEffect(markIntroSeen, []);

  if (launchOver) return <Redirect href="/log-in" />;

  return (
    <IntroScreen
      ctaTitle="Get started"
      onPress={() => router.push('/log-in')}
      caption="Log in or create a free account"
    />
  );
}
