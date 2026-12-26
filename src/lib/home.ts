// Where home is, the main city miles are counted from, and whether they have been back. Kept on this phone only: nothing in this
// file may reach the server, because it says roughly where someone lives (PRD rule 20).
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { cityById, citiesWithin, milesBetween, type City } from './cities';
import metros from './cities/metros.json';

/** Nothing this close to home is counted or shown (PRD rule 20). */
export const MILES_AROUND_HOME = 50;

const thousandsAround: Record<string, number | undefined> = metros;

type Saved = {
  homeCityId: number | null;
  /** The main city they picked, or null for the one worked out here. */
  chosenCityId: number | null;
  /** They have been near home since the last city that counted, so the next one starts a new journey. */
  hasBeenHome?: boolean;
};

export async function getHome(userId: string): Promise<City | null> {
  const { homeCityId } = await read(userId);
  return homeCityId === null ? null : cityById(homeCityId);
}

/** From the home step of onboarding, or Settings. Forgets a main city picked for the old home. */
export async function setHome(userId: string, cityId: number): Promise<void> {
  await write(userId, { ...(await read(userId)), homeCityId: cityId, chosenCityId: null });
}

/** For deleting an account. Signing out keeps it, so the same person finds it again. */
export async function forgetHome(userId: string): Promise<void> {
  if (Platform.OS === 'web') localStorage.removeItem(key(userId));
  else await SecureStore.deleteItemAsync(key(userId));
}

export async function isNearHome(userId: string, place: { latitude: number; longitude: number }): Promise<boolean> {
  const home = await getHome(userId);
  return home !== null && milesBetween(home, place) <= MILES_AROUND_HOME;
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

/** The city with the most people in and around it within 50 miles, or home's own city if none is known. */
export function mainCityNear(home: City): City {
  let biggest = home;
  for (const city of citiesWithin(MILES_AROUND_HOME, home)) {
    if ((thousandsAround[city.id] ?? 0) > (thousandsAround[biggest.id] ?? 0)) biggest = city;
  }
  return biggest;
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
