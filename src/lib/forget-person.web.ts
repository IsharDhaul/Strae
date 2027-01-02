import { forgetHome } from './home';

// A browser keeps no trips, photos or maps. The key is from components/search/recents-store.web.ts.
export async function forgetPerson(personId: string): Promise<void> {
  await forgetHome(personId);
  localStorage.removeItem(`recent-searches.${personId}`);
}
