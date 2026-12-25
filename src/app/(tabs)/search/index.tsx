import { ProfileButton, TopBar } from '@/components/ui/top-bar';
import { UnbuiltScreen } from '@/components/ui/unbuilt-screen';

export default function SearchScreen() {
  return (
    <UnbuiltScreen
      name="Search"
      title="Search"
      bar={<TopBar alignToContent right={<ProfileButton />} />}
    />
  );
}
