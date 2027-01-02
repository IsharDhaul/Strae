// A browser can't make or send a card's picture: we only ship on iPhone, and the packages that do it
// are native. This keeps them out of the browser build, so the screens can still be checked there.

import type { RefObject } from 'react';

import type { ShotView } from './card';
import type { Design } from './designs';

export const metaAppId = process.env.EXPO_PUBLIC_META_APP_ID?.trim() ?? '';

export const canMakePictures = false;

export type Outcome = 'done' | 'stopped' | 'no-access' | 'no-instagram';

const notHere = () => Promise.reject(new Error('Story cards are only made on an iPhone'));

export const takePicture: (view: RefObject<ShotView | null>, design: Design) => Promise<string> = notHere;
export const saveToPhotos: (uri: string) => Promise<Outcome> = notHere;
export const sendToStory: (uri: string) => Promise<Outcome> = notHere;
export const sendInMessage: (uri: string) => Promise<Outcome> = notHere;
