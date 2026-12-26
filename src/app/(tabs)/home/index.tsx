import { router } from 'expo-router';
import { Bell } from 'phosphor-react-native/src/icons/Bell';

import { NavButton } from '@/components/ui/nav-button';
import { ProfileButton, TopBar } from '@/components/ui/top-bar';
import { UnbuiltScreen } from '@/components/ui/unbuilt-screen';
import { Wordmark } from '@/components/ui/wordmark';
import { colors } from '@/constants/colors';
import { size } from '@/constants/layout';

export default function HomeScreen() {
  return (
    <UnbuiltScreen
      name="Home"
      bar={
        <TopBar
          alignToContent
          left={<Wordmark />}
          right={
            <>
              <NavButton
                label="Notifications"
                icon={<Bell size={size.iconSmall} color={colors.ink} />}
                onPress={() => router.push('/notifications')}
              />
              <ProfileButton />
            </>
          }
        />
      }
    />
  );
}
