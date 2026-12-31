// Friends, following, blocking, and other people's pages. Nothing here lists strangers (PRD rule
// 23). The Search tab finds people with `search` in search.ts, and Find friends with `findPeople` here.

import { linkTo } from '../links';
import { ask, myId } from '../request';
import { CITY, PERSON, toCity, toPerson } from '../rows';
import { DataError, type Creator, type Friends, type Person, type PersonPage, type Relation } from '../shapes';
import { supabase } from '../supabase';

export async function getFriends(): Promise<Friends> {
  const me = await myId();
  const [friends, requests, sent] = await Promise.all([
    ask(supabase.rpc('get_friends')),
    ask(supabase.rpc('get_friend_requests')),
    ask(
      supabase
        .from('friendships')
        .select(`person:people!friendships_addressee_id_fkey(${PERSON})`)
        .eq('requester_id', me)
        .eq('status', 'requested')
        .order('created_at', { ascending: false }),
    ),
  ]);
  const byId = new Map(friends.map((row) => [row.id, toPerson(row)]));
  return {
    requests: requests.map((row) => ({ from: toPerson(row), knows: row.knows.flatMap((id) => byId.get(id) ?? []) })),
    sent: sent.map(({ person }) => toPerson(person)),
    friends: friends.map((row) => ({
      person: toPerson(row),
      // Both are empty when their setting hides them, though the generated types can't say so.
      counts: row.cities === null ? null : { cities: row.cities, countries: row.countries },
    })),
  };
}

/** Asking someone who has already asked you makes you friends. */
export async function sendFriendRequest(personId: string): Promise<void> {
  const me = await myId();
  const relation = await relationTo(me, personId);
  if (relation === 'request-received') await acceptRequest(me, personId);
  if (relation !== 'none') return;
  await ask(supabase.from('friendships').insert({ requester_id: me, addressee_id: personId }));
}

export async function answerFriendRequest(fromId: string, accept: boolean): Promise<Friends> {
  const me = await myId();
  if (accept) {
    await acceptRequest(me, fromId);
  } else {
    await ask(
      supabase
        .from('friendships')
        .delete()
        .eq('requester_id', fromId)
        .eq('addressee_id', me)
        .eq('status', 'requested'),
    );
  }
  return getFriends();
}

/** Also takes back a request that was sent. */
export async function removeFriend(personId: string): Promise<void> {
  await ask(supabase.from('friendships').delete().or(between(await myId(), personId)));
}

/**
 * Leaves out current friends, and anyone whose `findableByPhone` is off. Phone numbers are hashed on
 * the phone first, and none are kept. Each is the SHA-256, in lowercase hex, of a number with its
 * country code, such as +12025550104. Throws `too-many-tries` past the daily limit.
 */
export async function findFriendsFromContacts(hashedPhones: string[]): Promise<Person[]> {
  const [found, friends] = await Promise.all([
    ask(supabase.rpc('match_contacts', { phone_hashes: hashedPhones })),
    ask(supabase.rpc('get_friends')),
  ]);
  const friendIds = new Set(friends.map((friend) => friend.id));
  return found.filter((person) => !friendIds.has(person.id)).map(toPerson);
}

/**
 * For the search field on Find friends: people the user has a link to, by part of a name or username,
 * and anyone else only by their whole username (PRD rule 23). At most 20.
 *
 * `search` in search.ts finds the same people, but it counts a search that finds nothing, and keeps
 * its words for the shorts topic picker. What is typed here is someone's name, so it must never be
 * kept or reach an AI model (hard rule 6). This asks about people only and counts nothing.
 */
export async function findPeople(text: string): Promise<Person[]> {
  if (text.trim() === '') return [];
  return (await ask(supabase.rpc('search_people', { query: text }))).map(toPerson);
}

export async function getMyFriendLink(): Promise<{ url: string }> {
  return { url: linkTo('person', await myId()) };
}

export async function getPerson(personId: string): Promise<PersonPage> {
  const me = await myId();
  const [[row], relation, hidden, globe] = await Promise.all([
    ask(supabase.rpc('get_person', { person_id: personId })),
    relationTo(me, personId),
    ask(supabase.from('board_hides').select('hidden_id').eq('user_id', me).eq('hidden_id', personId)),
    readGlobe(me, personId),
  ]);
  if (!row) throw new DataError('not-found');
  return { person: toPerson(row), relation, joinedIn: row.joined_in, isHiddenFromMyBoards: hidden.length > 0, globe };
}

export async function getCreator(personId: string): Promise<Creator> {
  const [row] = await ask(supabase.rpc('get_creator', { person_id: personId }));
  if (!row) throw new DataError('not-found');
  const cityId: number | null = row.city_id;
  return {
    person: toPerson(row),
    hasCreatorBadge: row.has_creator_badge,
    bio: row.bio,
    livesIn:
      cityId === null ? null : toCity(await ask(supabase.from('cities').select(CITY).eq('id', cityId).single())),
    postingSince: row.posting_since,
    clipCount: row.clip_count,
    placeCount: row.place_count,
    followerCount: row.follower_count,
    isFollowed: row.is_followed,
  };
}

export async function getCreatorLink(personId: string): Promise<{ url: string }> {
  return { url: linkTo('creator', personId) };
}

export async function setFollowing(personId: string, isFollowed: boolean): Promise<void> {
  const row = { user_id: await myId(), creator_id: personId };
  await ask(
    isFollowed
      ? supabase.from('follows').upsert(row, { onConflict: 'user_id,creator_id', ignoreDuplicates: true })
      : supabase.from('follows').delete().match(row),
  );
}

/** "Hide from boards", for one friend. It changes only your own boards, and they are not told. */
export async function setHiddenFromBoards(personId: string, isHidden: boolean): Promise<void> {
  const row = { user_id: await myId(), hidden_id: personId };
  await ask(
    isHidden
      ? supabase.from('board_hides').upsert(row, { onConflict: 'user_id,hidden_id', ignoreDuplicates: true })
      : supabase.from('board_hides').delete().match(row),
  );
}

export async function getBlocked(): Promise<Person[]> {
  const rows = await ask(
    supabase
      .from('blocks')
      .select(`person:people!blocks_blocked_id_fkey(${PERSON})`)
      .eq('blocker_id', await myId())
      .order('created_at', { ascending: false }),
  );
  return rows.map(({ person }) => toPerson(person));
}

/** Also ends the friendship. */
export async function setBlocked(personId: string, isBlocked: boolean): Promise<void> {
  const row = { blocker_id: await myId(), blocked_id: personId };
  await ask(
    isBlocked
      ? supabase.from('blocks').upsert(row, { onConflict: 'blocker_id,blocked_id', ignoreDuplicates: true })
      : supabase.from('blocks').delete().match(row),
  );
}

// ---------- Helpers ----------

/** Whichever of the two asked. */
function between(me: string, personId: string): string {
  return `and(requester_id.eq.${me},addressee_id.eq.${personId}),and(requester_id.eq.${personId},addressee_id.eq.${me})`;
}

async function relationTo(me: string, personId: string): Promise<Relation> {
  if (personId === me) return 'me';
  const [row] = await ask(supabase.from('friendships').select('requester_id, status').or(between(me, personId)));
  if (!row) return 'none';
  if (row.status === 'accepted') return 'friend';
  return row.requester_id === me ? 'request-sent' : 'request-received';
}

async function acceptRequest(me: string, fromId: string): Promise<void> {
  await ask(
    supabase
      .from('friendships')
      .update({ status: 'accepted' })
      .eq('requester_id', fromId)
      .eq('addressee_id', me)
      .select('requester_id')
      .single(),
  );
}

/** Null when their setting hides it. */
async function readGlobe(me: string, personId: string): Promise<PersonPage['globe']> {
  const [[counts], visited, theirs, myVisits, mine] = await Promise.all([
    ask(supabase.rpc('get_globe_counts', { person_id: personId })),
    ask(supabase.from('shared_visits').select(`city:cities(${CITY})`).eq('user_id', personId)),
    ask(
      supabase
        .from('shared_rankings')
        .select('city_id, score')
        .eq('user_id', personId)
        .eq('kind', 'city')
        .order('position'),
    ),
    ask(supabase.from('visits').select('city_id')),
    ask(supabase.from('rankings').select('city_id, score').eq('kind', 'city')),
  ]);
  if (!counts) return null;
  const cities = visited.flatMap(({ city }) => (city ? [toCity(city)] : []));
  const byId = new Map(cities.map((city) => [city.id, city]));
  const beenTo = new Set(myVisits.map((visit) => visit.city_id));
  const myScores = new Map(mine.map((row) => [row.city_id, row.score]));
  const theirScores = new Map(theirs.map((row) => [row.city_id, row.score]));
  return {
    counts: { cities: counts.cities, countries: counts.countries, daysAway: counts.days_away },
    cities,
    topCities: theirs
      .flatMap(({ city_id: cityId, score }) => {
        const city = cityId === null ? undefined : byId.get(cityId);
        return city && score !== null ? [{ city, score }] : [];
      })
      .slice(0, 5),
    bothBeen:
      personId === me
        ? []
        : cities
            .filter((city) => beenTo.has(city.id))
            .map((city) => ({
              city,
              myScore: myScores.get(city.id) ?? null,
              theirScore: theirScores.get(city.id) ?? null,
            })),
  };
}
