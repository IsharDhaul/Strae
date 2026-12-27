import { Redirect, useLocalSearchParams } from 'expo-router';

/** Where a shared link to a city lands. Its page is the same one places use. */
export default function CityLink() {
  const { city } = useLocalSearchParams<{ city: string }>();
  return <Redirect href={{ pathname: '/place/[place]', params: { place: city } }} />;
}
