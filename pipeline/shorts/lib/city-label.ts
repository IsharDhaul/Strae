// Decides whether a short may show its city's name. Our code writes the label, never Claude, and only
// if the shot it is drawn on and more than half of all the clips are proven to be of the city. That is
// the first shot, or the last one in the slow reveal. The final check works it out again. Clips without a proof are listed at the end of a run, for a person to look at.

import type { CheckedShot, ClipCheck, FootageCheckResult } from '../stages/footage-check.ts';
import type { FoundClip } from '../sources/source.ts';
import { namesHome, otherPlacesIn, type Home } from './other-place.ts';
import { hasOurLetters, namesPlace } from './places.ts';
import { clipKey } from './used-clips.ts';

/** `seen` is what Gemini recognized the city by. `text` is the name in the clip's own text. Null is no proof. */
export type CityProof = { shot: number; clip: string; seen: string | null; text: string | null };
/** `text` is what the video shows, or null. `reason` says why. */
export type CityLabel = { text: string | null; reason: string; proofs: CityProof[]; /** Drawn on the last shot, so that the slow reveal doesn't give the city away. */ onLast?: boolean };

/** The last look at a clip. One that got longer was looked at twice. */
export function lastLook({ checks }: Pick<FootageCheckResult, 'checks'>, { shot, clip }: Pick<CheckedShot, 'shot' | 'clip'>): ClipCheck | undefined {
  return checks.findLast((one) => one.shot === shot && one.clip === clipKey(clip));
}

/** The name of the city, or of a landmark in it, in the clip's text. A text that also names another city, town or country proves nothing. */
export function cityInText({ about }: Pick<FoundClip, 'about'>, home: Home, sights: string[]): string | null {
  if (otherPlacesIn(about, home, true).length > 0) return null;
  return namesHome(about, home) ? home.city : (sights.find((name) => namesPlace(about, name)) ?? null);
}

export function hasProof({ seen, text }: Pick<CityProof, 'seen' | 'text'>): boolean {
  return seen !== null || text !== null;
}

export function cityLabelFor(footage: Pick<FootageCheckResult, 'shots' | 'checks'>, home: Home, sights: string[], onLast = false): CityLabel {
  const proofs = footage.shots.map(({ shot, clip }) => ({
    shot,
    clip: clipKey(clip),
    seen: lastLook(footage, { shot, clip })?.citySeen ?? null,
    text: cityInText(clip, home, sights),
  }));
  const proven = proofs.filter(hasProof).length;
  const count = `${proven} of ${proofs.length} clips ${proven === 1 ? 'is' : 'are'} proven to be of ${home.city}`;
  const where = onLast ? { onLast } : {};
  const none = (reason: string): CityLabel => ({ text: null, reason, proofs, ...where });
  // The shot the label is drawn on always needs its own proof.
  const [labeled, name] = onLast ? [proofs.at(-1), 'last'] : [proofs[0], 'first'];
  if (!labeled || !hasProof(labeled)) return none(`nothing proves that the ${name} shot is in ${home.city}`);
  if (proven * 2 <= proofs.length) return none(`only ${count}, and it has to be more than half`);
  if (!hasOurLetters(home.city)) return none('the name has a letter our font lacks');
  return { text: home.city, reason: `${count}, with the ${name} shot`, proofs, ...where };
}

/** What is wrong with a saved label, given what the clips prove now. A clip may have gained a proof since. */
export function labelProblems(saved: CityLabel, now: CityLabel): string[] {
  if (saved.text === null) return [];
  if (saved.text !== now.text) return [`the label says ${saved.text}, but ${now.reason}. Make this short again`];
  const isSame = saved.proofs.length === now.proofs.length && saved.proofs.every(({ shot, clip, seen }, i) => shot === now.proofs[i].shot && clip === now.proofs[i].clip && seen === now.proofs[i].seen);
  return isSame ? [] : ['the saved proofs are not of the clips in the video'];
}

/** How a clip passed, in words. */
export function proofText({ shot, seen, text }: CityProof): string {
  const ways = [seen !== null && `Gemini recognized it by ${seen}`, text !== null && `its Pixabay text names ${text}`].filter((way) => way !== false);
  return `shot ${shot}: ${ways.join(', and ') || 'no proof'}`;
}
