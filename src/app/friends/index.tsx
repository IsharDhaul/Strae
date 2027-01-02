// Friends (mock 7.3), Find friends (7.4 and 7.5) and a friend's page (7.6). They are one route, told
// apart by what the address carries, so all three stay behind sign-in: see `friendsHref`. In a
// development build, strae://friends?sample=full shows made-up people.

import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';

import { realFriends } from '@/components/friends/data';
import { FindFriends } from '@/components/friends/find-friends';
import { FriendsList } from '@/components/friends/friends-list';
import { PersonPage } from '@/components/friends/person-page';
import { asSampleName, sampleFriends } from '@/components/friends/sample';

export default function FriendsScreen() {
  const params = useLocalSearchParams<{ view?: string; person?: string; sample?: string }>();
  const sample = asSampleName(params.sample);
  const source = useMemo(() => (sample ? sampleFriends(sample) : realFriends), [sample]);
  // A fresh screen for each, so nothing made up is ever left beside what is real.
  const key = sample ?? 'mine';

  if (params.person) return <PersonPage key={`${key} ${params.person}`} source={source} personId={params.person} />;
  if (params.view === 'find') return <FindFriends key={key} source={source} sample={sample} />;
  return <FriendsList key={key} source={source} sample={sample} />;
}
