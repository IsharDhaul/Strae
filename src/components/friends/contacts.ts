// "From your contacts" on Find friends (7.4, 7.5). The iPhone asks for contacts only when that row is
// tapped. Only phone numbers are read, never names, and each number is turned into a hash on the
// phone before anything is sent. Nothing here keeps a number (R36).

import { Contact, ContactField, getPermissionsAsync, requestPermissionsAsync } from 'expo-contacts';

import { hashNumbers } from '@/components/friends/contact-hashes';
import { findFriendsFromContacts } from '@/lib/data/friends';
import type { Person } from '@/lib/shapes';

export type ContactsAnswer =
  /** `isPartial` when the person let Strae see only some contacts, which iOS 18 offers */
  | { kind: 'checked'; people: Person[]; isPartial: boolean }
  /** They said no, now or before. iOS asks only once, so the way back is iPhone Settings */
  | { kind: 'refused' };

export async function findInContacts(): Promise<ContactsAnswer> {
  let permission = await getPermissionsAsync();
  if (!permission.granted && permission.canAskAgain) permission = await requestPermissionsAsync();
  if (!permission.granted) return { kind: 'refused' };

  const contacts = await Contact.getAllDetails([ContactField.PHONES]);
  const hashes = hashNumbers(contacts.flatMap(({ phones }) => phones.flatMap(({ number }) => number ?? [])));
  return {
    kind: 'checked',
    // With no numbers there is nothing to ask the server.
    people: hashes.length === 0 ? [] : await findFriendsFromContacts(hashes),
    isPartial: permission.accessPrivileges === 'limited',
  };
}
