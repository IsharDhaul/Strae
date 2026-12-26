// Keeps a sign-in in the phone's secure storage (the Keychain on iPhone) so it survives closing
// the app. Some iPhones have refused values over about 2,048 bytes and a sign-in can be longer, so
// it is saved in pieces. New pieces go beside the old ones, and one small entry then switches over
// to them. If the app closes halfway through a save, the old sign-in is still whole.
import * as SecureStore from 'expo-secure-store';

const PIECE_LENGTH = 2000;

// Readable while the phone is locked, once it has been unlocked since it was turned on. Never
// copied to another phone by a backup.
const options: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

type Pointer = { slot: 'a' | 'b'; count: number };

const pieceKey = (key: string, slot: Pointer['slot'], index: number) => `${key}.${slot}.${index}`;

async function readPointer(key: string): Promise<Pointer | null> {
  const match = /^([ab]):(\d+)$/.exec((await SecureStore.getItemAsync(key)) ?? '');
  return match ? { slot: match[1] as Pointer['slot'], count: Number(match[2]) } : null;
}

async function deletePieces(key: string, { slot, count }: Pointer) {
  for (let i = 0; i < count; i++) {
    await SecureStore.deleteItemAsync(pieceKey(key, slot, i));
  }
}

// One at a time, so a read never lands in the middle of a save.
let last: Promise<unknown> = Promise.resolve();
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const result = last.then(work);
  last = result.catch(() => undefined);
  return result;
}

export const sessionStorage = {
  getItem: (key: string) =>
    inTurn(async () => {
      const pointer = await readPointer(key);
      if (!pointer) return null;
      let text = '';
      for (let i = 0; i < pointer.count; i++) {
        const piece = await SecureStore.getItemAsync(pieceKey(key, pointer.slot, i));
        if (piece === null) return null;
        text += piece;
      }
      return decodeURIComponent(text);
    }),

  setItem: (key: string, value: string) =>
    inTurn(async () => {
      const old = await readPointer(key);
      const slot = old?.slot === 'a' ? 'b' : 'a';
      // Encoding makes every character one byte, so a piece's length is its size.
      const text = encodeURIComponent(value);
      const count = Math.ceil(text.length / PIECE_LENGTH);
      for (let i = 0; i < count; i++) {
        const piece = text.slice(i * PIECE_LENGTH, (i + 1) * PIECE_LENGTH);
        await SecureStore.setItemAsync(pieceKey(key, slot, i), piece, options);
      }
      await SecureStore.setItemAsync(key, `${slot}:${count}`, options);
      if (old) await deletePieces(key, old);
    }),

  removeItem: (key: string) =>
    inTurn(async () => {
      const old = await readPointer(key);
      await SecureStore.deleteItemAsync(key);
      if (old) await deletePieces(key, old);
    }),
};
