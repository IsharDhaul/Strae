import { Redirect, useLocalSearchParams } from 'expo-router';

/** Where a shared link to a country lands. Its page is the same one places use. */
export default function CountryLink() {
  const { country } = useLocalSearchParams<{ country: string }>();
  return <Redirect href={{ pathname: '/place/[place]', params: { place: country } }} />;
}
