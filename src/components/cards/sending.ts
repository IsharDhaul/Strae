// Turning a card on screen into a picture, and sending that picture somewhere. The picture is made
// on the phone and is only ever a file in the app's temporary folder until the person sends it.
// sending.web.ts stands in for this in a browser, where none of it can run.

import { Asset, requestPermissionsAsync } from 'expo-media-library';
import type { RefObject } from 'react';
import { Linking } from 'react-native';
import Share, { Social } from 'react-native-share';
import { captureRef } from 'react-native-view-shot';

import { colors } from '@/constants/colors';

import type { ShotView } from './card';
import { pixelsOf, type Design } from './designs';

/**
 * The Meta app ID that Instagram asks for with a story. It is an ID, not a secret: every app that
 * shares to a story ships its own. Without it, Send it has no story row.
 */
export const metaAppId = process.env.EXPO_PUBLIC_META_APP_ID?.trim() ?? '';

export const canMakePictures = true;

export type Outcome = 'done' | 'stopped' | 'no-access' | 'no-instagram';

/** A PNG at the card's full size. The file lasts until the app closes. */
export async function takePicture(view: RefObject<ShotView | null>, design: Design): Promise<string> {
  return captureRef(view, { format: 'png', result: 'tmpfile', ...pixelsOf(design) });
}

/** Asks only to add photos, never to read them. */
export async function saveToPhotos(uri: string): Promise<Outcome> {
  const { granted } = await requestPermissionsAsync(true);
  if (!granted) return 'no-access';
  await Asset.create(uri);
  return 'done';
}

/** Opens Instagram's story editor with the card as the whole picture. */
export async function sendToStory(uri: string): Promise<Outcome> {
  if (!(await Linking.canOpenURL('instagram-stories://share'))) return 'no-instagram';
  await Share.shareSingle({
    social: Social.InstagramStories,
    appId: metaAppId,
    backgroundImage: uri,
    // Instagram shows these only if the picture doesn't fill the screen.
    backgroundTopColor: colors.bg,
    backgroundBottomColor: colors.bg,
  });
  return 'done';
}

/** Opens a new message with the card attached. The person picks who gets it. */
export async function sendInMessage(uri: string): Promise<Outcome> {
  const { success } = await Share.shareSingle({ social: Social.Sms, message: '', url: uri, type: 'image/png' });
  return success ? 'done' : 'stopped';
}
