import { Clipboard, Platform, Share } from 'react-native';

import type { ToastMessage } from '@/components/clip/toast';
import { failureWords } from '@/components/clip/words';

type Link = Promise<{ url: string }>;

/** Opens the phone's own share sheet (5.9). */
export async function shareLink(link: Link, showToast: (message: ToastMessage) => void): Promise<void> {
  try {
    const { url } = await link;
    // Some browsers have no share sheet. Every iPhone does.
    if (Platform.OS === 'web' && !('share' in navigator)) {
      showToast({ text: 'This browser can’t share' });
      return;
    }
    await Share.share(Platform.OS === 'ios' ? { url } : { message: url });
  } catch (error) {
    // A browser throws this when someone closes its share sheet. iOS doesn't throw.
    if (error instanceof Error && error.name === 'AbortError') return;
    showToast({ text: failureWords(error, 'share.', 'The link didn’t load.') });
  }
}

export async function copyLink(link: Link, showToast: (message: ToastMessage) => void): Promise<void> {
  try {
    const { url } = await link;
    // React Native's own clipboard is marked as going away. It still works, and its replacement,
    // expo-clipboard, needs a new iPhone build.
    Clipboard.setString(url);
    showToast({ text: 'Link copied', worked: true });
  } catch (error) {
    showToast({ text: failureWords(error, 'copy the link.', 'The link wasn’t copied.') });
  }
}
