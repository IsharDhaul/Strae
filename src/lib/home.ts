// Where home is, where it was before and when, the main city miles are counted from, and whether they
// have been back. Kept on this phone only: nothing in this file may reach the server, because it says
// roughly where someone lives (PRD rule 20).
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { cityById, type City } from './cities';
import { currentHomes, isNearAny, mainCityNear, MILES_AROUND_HOME, type Homes, type OtherHome, type StartedFrom } from './homes';
import type { Day, Month } from './shapes';

export { mainCityNear, MILES_AROUND_HOME };

type Saved = {
  homeCityId: number | null;
  /** The main city they picked, or null for the one worked out here. */
  chosenCityId: number | null;
  /** They have been near home since the last city that counted, so the next one starts a new journey. */
  hasBeenHome?: boolean;
  /** Which of their homes that was. */
  lastHomeId?: number;
  /** Past homes, and a second one they have now. */
  others?: { cityId: number; from: Month | null; to: Month | null }[];
};

/** The Keychain has refused values over about 2,048 bytes, and this many fit well inside that. */
export const MOST_OTHER_HOMES = 12;
const MOST_STARTED = { trips: 24, days: 24 };

export async function getHome(userId: string): Promise<City | null> {
  const { homeCityId } = await read(userId);
  return homeCityId === null ? null : cityById(homeCityId);
}

/** Every home, past ones too. Null until they have set one. */
export async function getHomes(userId: string): Promise<Homes | null> {
  const { homeCityId, others = [] } = await read(userId);
  const main = homeCityId === null ? null : cityById(homeCityId);
  if (!main) return null;
  return {
    main,
    others: others.flatMap(({ cityId, from, to }) => {
      const city = cityById(cityId);
      return city ? [{ city, from, to }] : [];
    }),
  };
}

/**
 * From the home step of onboarding, or Settings. A new home forgets a main city picked for the old
 * one. Their other homes stay, unless the second one is now covered by this one.
 */
export async function setHome(userId: string, cityId: number): Promise<void> {
  const saved = await read(userId);
  if (saved.homeCityId === cityId) return;
  const home = cityById(cityId);
  const others = (saved.others ?? []).filter((other) => {
    const city = other.to === null && home ? cityById(other.cityId) : null;
    return !city || !home || !isNearAny([home], city);
  });
  await write(userId, { ...saved, homeCityId: cityId, chosenCityId: null, others });
}

/** Past homes, and the second one they have now. Replaces the ones saved before. */
export async function setOtherHomes(userId: string, others: OtherHome[]): Promise<void> {
  await write(userId, {
    ...(await read(userId)),
    others: others.slice(0, MOST_OTHER_HOMES).map(({ city, from, to }) => ({ cityId: city.id, from, to })),
  });
}

export async function getStartedFrom(userId: string): Promise<StartedFrom> {
  const text = await readText(startedKey(userId));
  return text === null ? { trips: {}, days: {} } : (JSON.parse(text) as StartedFrom);
}

/** Added to the ones known. Only the newest are kept, and the others fall back to the dates. */
export async function addStartedFrom(userId: string, more: Partial<StartedFrom>): Promise<void> {
  const known = await getStartedFrom(userId);
  const newest = (all: Record<string, number | undefined>, most: number) =>
    Object.fromEntries(Object.entries(all).slice(-most));
  await writeText(
    startedKey(userId),
    JSON.stringify({
      trips: newest({ ...known.trips, ...more.trips }, MOST_STARTED.trips),
      days: newest({ ...known.days, ...more.days }, MOST_STARTED.days),
    }),
  );
}

/** For deleting an account. Signing out keeps it, so the same person finds it again. */
export async function forgetHome(userId: string): Promise<void> {
  for (const name of [key(userId), startedKey(userId)]) {
    if (Platform.OS === 'web') localStorage.removeItem(name);
    else await SecureStore.deleteItemAsync(name);
  }
}

/** The home they have now that this is near, or null. Going between two of them is never counted. */
export async function homeNear(userId: string, place: { latitude: number; longitude: number }): Promise<City | null> {
  const homes = await getHomes(userId);
  return homes && (currentHomes(homes).find((home) => isNearAny([home], place)) ?? null);
}

export async function hasBeenHome(userId: string): Promise<boolean> {
  return (await read(userId)).hasBeenHome ?? false;
}

/** The app was opened near this home, so the journey before is over. */
export async function arrivedHome(userId: string, home: City): Promise<void> {
  const saved = await read(userId);
  if (saved.hasBeenHome && saved.lastHomeId === home.id) return;
  await write(userId, { ...saved, hasBeenHome: true, lastHomeId: home.id });
}

/** The first city away counted on `day`. Remembers which of two homes they left from. */
export async function leftHome(userId: string, day: Day): Promise<void> {
  const saved = await read(userId);
  if (!saved.hasBeenHome) return;
  if (saved.lastHomeId !== undefined && saved.lastHomeId !== saved.homeCityId) {
    await addStartedFrom(userId, { days: { [day]: saved.lastHomeId } });
  }
  await write(userId, { ...saved, hasBeenHome: false });
}

export async function getSavedMainCity(userId: string): Promise<{ city: City; isChosen: boolean } | null> {
  const { homeCityId, chosenCityId } = await read(userId);
  const chosen = chosenCityId === null ? null : cityById(chosenCityId);
  if (chosen) return { city: chosen, isChosen: true };
  const home = homeCityId === null ? null : cityById(homeCityId);
  return home && { city: mainCityNear(home), isChosen: false };
}

/** Null goes back to the one worked out from home. */
export async function saveMainCity(userId: string, cityId: number | null): Promise<void> {
  await write(userId, { ...(await read(userId)), chosenCityId: cityId });
}

// Each account has its own, so two people sharing a phone never see each other's.
const key = (userId: string) => `home.${userId}`;
const startedKey = (userId: string) => `started-from.${userId}`;

async function read(userId: string): Promise<Saved> {
  const text = await readText(key(userId));
  return text === null ? { homeCityId: null, chosenCityId: null } : (JSON.parse(text) as Saved);
}

const write = (userId: string, saved: Saved) => writeText(key(userId), JSON.stringify(saved));

async function readText(name: string): Promise<string | null> {
  return Platform.OS === 'web' ? localStorage.getItem(name) : await SecureStore.getItemAsync(name);
}

async function writeText(name: string, text: string): Promise<void> {
  if (Platform.OS === 'web') localStorage.setItem(name, text);
  else await SecureStore.setItemAsync(name, text);
}
