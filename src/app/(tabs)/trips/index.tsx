import { router } from 'expo-router';

import { NavButton } from '@/components/ui/nav-button';
import { TopBar } from '@/components/ui/top-bar';
import { UnbuiltScreen } from '@/components/ui/unbuilt-screen';

export default function TripsScreen() {
  return (
    <UnbuiltScreen
      name="Trips"
      title="Trips"
      bar={
        <TopBar
          left={<NavButton text="Been" onPress={() => router.push('/been')} />}
          right={<NavButton text="Want to go" onPress={() => router.push('/trips/want-to-go')} />}
        />
      }
    />
  );
}
