import { Redirect } from 'expo-router';

/** The app always opens on Home. */
export default function Index() {
  return <Redirect href="/home" />;
}
