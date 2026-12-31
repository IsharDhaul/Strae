import type { Ref } from 'react';

import type { City, Globe as GlobeData } from '@/lib/shapes';

import type { Spring } from '@/constants/motion';

import type { GlobeCamera } from './camera';
import type { Place } from './geometry';
import type { Leg } from './legs';

export type GlobeHandle = {
  /** Brings a place to the middle. With Reduce Motion it is a short fade. */
  turnTo: (place: Place) => void;
};

export type GlobeProps = {
  ref?: Ref<GlobeHandle>;
  /** Null for a bare globe, such as the one behind the welcome screen */
  data: Pick<GlobeData, 'counts' | 'lights' | 'rings' | 'routes'> | null;
  /**
   * Where the tide rings go: the homes they have now, the main one first. Only ever pass the signed-in
   * person's own, read from their phone: nobody else may see them (PRD rule 20).
   */
  homes?: Place[];
  /** Past homes, marked as lived in. Only their own, like `homes` */
  pastHomes?: (Place & { name: string })[];
  width: number;
  height: number;
  /** Half the globe's width. Left out, it nearly fills the space */
  radius?: number;
  /** How far down the middle of the globe is. Left out, it is halfway */
  middle?: number;
  /** The place facing you at first */
  start?: Place;
  /** Degrees a second when nobody touches it. Never turns by itself with Reduce Motion */
  spin?: number;
  /** Shared by screens that show one globe between them. It then moves to this screen's place and size */
  camera?: GlobeCamera;
  /** How it moves there. Left out, it is the globe's own spring */
  move?: Spring;
  /** False hides the plane. It only ever flies legs that are flights, and the routes stay either way */
  plane?: boolean;
  /** The past trip just found: its route is drawn from the start, brighter than the rest */
  newest?: string;
  /** The most names shown at once */
  names?: number;
  /** Writes "Home" beside the main home's ring */
  nameHome?: boolean;
  /** False on a screen nobody can see, to save the battery */
  active?: boolean;
  /** False for a globe that is only a backdrop: it can't be turned, and VoiceOver skips it */
  interactive?: boolean;
  /**
   * The plane has started another flight. Also called for the first one, and with null when there is
   * nothing to fly. `index` and `count` are among the flights only.
   */
  onLegChange?: (leg: (Leg & { index: number; count: number }) | null) => void;
  /** Someone turned it with a finger */
  onTurned?: () => void;
  /** Someone tapped a light or a ring, or picked it with VoiceOver. The globe turns there by itself */
  onPressCity?: (city: City) => void;
};
