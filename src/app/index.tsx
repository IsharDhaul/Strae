import { Redirect } from 'expo-router';

import { useEntry } from '@/hooks/use-entry';

/** The app opens on Home, or on Welcome for anyone who has not finished signing up. */
export default function Index() {
  const { stage } = useEntry();
  if (stage === 'in') return <Redirect href="/home" />;
  return <Redirect href={stage === 'name' ? '/name' : '/welcome'} />;
}
