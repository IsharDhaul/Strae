// Decides whether a short may show its city's name. Our code writes the label, never Claude, and only
// if every clip in the video is proven to be of the city. The final check works it out again.

import type { CheckedShot, ClipCheck, FootageCheckResult } from '../stages/footage-check.ts';
import type { FoundClip } from '../sources/source.ts';
import { namesHome, otherPlacesIn, type Home } from './other-place.ts';
import { hasOurLetters, namesPlace } from './places.ts';
import { clipKey } from './used-clips.ts';

/** `seen` is what Gemini recognized the city by. `text` is the name in the clip's own text. Null is no proof. */
export type CityProof = { shot: number; clip: string; seen: string | null; text: string | null };
/** `text` is what the video shows, or null. `reason` says why. */
export type CityLabel = { text: string | null; reason: string; proofs: CityProof[] };

/** The last look at a clip. One that got longer was looked at twice. */
export function lastLook({ checks }: Pick<FootageCheckResult, 'checks'>, { shot, clip }: Pick<CheckedShot, 'shot' | 'clip'>): ClipCheck | undefined {
  return checks.findLast((one) => one.shot === shot && one.clip === clipKey(clip));
}

/** The name of the city, or of a landmark in it, in the clip's text. A text that also names another city, town or country proves nothing. */
export function cityInText({ about }: Pick<FoundClip, 'about'>, home: Home, sights: string[]): string | null {
  if (otherPlacesIn(about, home, true).length > 0) return null;
  return namesHome(about, home) ? home.city : (sights.find((name) => namesPlace(about, name)) ?? null);
}

export function cityLabelFor(footage: Pick<FootageCheckResult, 'shots' | 'checks'>, home: Home, sights: string[]): CityLabel {
  const proofs = footage.shots.map(({ shot, clip }) => ({
    shot,
    clip: clipKey(clip),
    seen: lastLook(footage, { shot, clip })?.citySeen ?? null,
    text: cityInText(clip, home, sights),
  }));
  const without = proofs.filter(({ seen, text }) => seen === null && text === null);
  if (without.length > 0) {
    const which = without.map(({ shot, clip }) => `shot ${shot} (${clip})`).join(' and ');
    return { text: null, reason: `nothing proves that ${which} is in ${home.city}`, proofs };
  }
  if (!hasOurLetters(home.city)) return { text: null, reason: 'the name has a letter our font lacks', proofs };
  return { text: home.city, reason: 'every clip is proven to be of the city', proofs };
}

/** What is wrong with a saved label, given what the clips prove now. A clip may have gained a proof since, but each needs one. */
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
