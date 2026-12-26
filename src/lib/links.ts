// Links people share. They open the app only on a phone that has it, until we have a domain for web
// addresses (D9). Then this is the one place to change.
const APP = 'strae://';

export function linkTo(page: 'invite' | 'person' | 'creator' | 'city' | 'place' | 'country', id: string | number): string {
  return `${APP}${page}/${id}`;
}
