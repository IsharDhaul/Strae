// Where home is, where it was before and when, the main city miles are counted from, and whether they
// have been back. Kept on this phone only: nothing in this file may reach the server, because it says
// roughly where someone lives (PRD rule 20).
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { cityById, type City } from './cities';
import { currentHomes, isNearAny, mainCityNear, MILES_AROUND_HOME, type Homes } from './homes';
import type { Month } from './shapes';

export { mainCityNear, MILES_AROUND_HOME };

type Saved = {
  homeCityId: number | null;
  /** The main city they picked, or null for the one worked out here. */
  chosenCityId: number | null;
  /** They have been near home since the last city that counted, so the next one starts a new journey. */
  hasBeenHome?: boolean;
  /** When they moved to the home they have now, if they said so. */
  since?: Month | null;
  /** Past homes, and a second one they have now. */
  others?: { cityId: number; from: Month | null; to: Month | null }[];
};

/** The Keychain has refused values over about 2,048 bytes, and this many fit well inside that. */
export const MOST_OTHER_HOMES = 12;

export async function getHome(userId: string): Promise<City | null> {
  const { homeCityId } = await read(userId);
  return homeCityId === null ? null : cityById(homeCityId);
}

/** Every home, past ones too. Null until they have set one. */
export async function getHomes(userId: string): Promise<Homes | null> {
  const { homeCityId, since = null, others = [] } = await read(userId);
  const main = homeCityId === null ? null : cityById(homeCityId);
  if (!main) return null;
  return {
    main,
    since,
    others: others.flatMap(({ cityId, from, to }) => {
      const city = cityById(cityId);
      return city ? [{ city, from, to }] : [];
    }),
  };
}

/**
 * From the home step of onboarding, or Settings. A new home forgets a main city picked for the old one
 * and when they moved. Other homes stay, unless the new home is one of them.
 */
export async function setHome(userId: string, cityId: number): Promise<void> {
  const saved = await read(userId);
  if (saved.homeCityId === cityId) return;
  const home = cityById(cityId);
  const others = (saved.others ?? []).filter((other) => {
    const city = cityById(other.cityId);
    return other.to !== null || !home || !city || !isNearAny([home], city);
  });
  await write(userId, { ...saved, homeCityId: cityId, chosenCityId: null, since: null, others });
}

/** Where else they live or lived, and when they moved to the home they have now. */
export async function setOtherHomes(userId: string, { since, others }: Pick<Homes, 'since' | 'others'>): Promise<void> {
  await write(userId, {
    ...(await read(userId)),
    since,
    others: others.slice(0, MOST_OTHER_HOMES).map(({ city, from, to }) => ({ cityId: city.id, from, to })),
  });
}

/** For deleting an account. Signing out keeps it, so the same person finds it again. */
export async function forgetHome(userId: string): Promise<void> {
  if (Platform.OS === 'web') localStorage.removeItem(key(userId));
  else await SecureStore.deleteItemAsync(key(userId));
}

/** Near any home they have now, so going between two of them is never counted. */
export async function isNearHome(userId: string, place: { latitude: number; longitude: number }): Promise<boolean> {
  const homes = await getHomes(userId);
  return homes !== null && isNearAny(currentHomes(homes), place);
}

export async function hasBeenHome(userId: string): Promise<boolean> {
  return (await read(userId)).hasBeenHome ?? false;
}

export async function setHasBeenHome(userId: string, hasBeen: boolean): Promise<void> {
  const saved = await read(userId);
  if ((saved.hasBeenHome ?? false) !== hasBeen) await write(userId, { ...saved, hasBeenHome: hasBeen });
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

async function read(userId: string): Promise<Saved> {
  const text = Platform.OS === 'web' ? localStorage.getItem(key(userId)) : await SecureStore.getItemAsync(key(userId));
  return text === null ? { homeCityId: null, chosenCityId: null } : (JSON.parse(text) as Saved);
}

async function write(userId: string, saved: Saved): Promise<void> {
  const text = JSON.stringify(saved);
  if (Platform.OS === 'web') localStorage.setItem(key(userId), text);
  else await SecureStore.setItemAsync(key(userId), text);
}
