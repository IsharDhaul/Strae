// Canada and much of the Caribbean share the US country code, +1, and some of those numbers cost far
// more to text. These are their area codes, from Google's libphonenumber. New ones appear every few
// years, so Twilio is also set to text the US only.
const ELSEWHERE = new Set(
  (
    // Canada
    '204 226 236 249 250 257 263 273 289 306 343 354 365 367 368 382 403 416 418 428 431 437 438 450 468 474 506 514 519 ' +
    '548 579 581 584 587 600 604 613 622 633 639 647 672 683 705 709 742 753 778 780 782 807 819 825 867 873 879 902 905 942 ' +
    // The Caribbean and Bermuda
    '242 246 264 268 284 345 441 473 649 658 664 721 758 767 784 809 829 849 868 869 876'
  ).split(' '),
);

/** With its country code, such as +12025550104. */
export function isUsNumber(phone: string): boolean {
  const [, area] = /^\+1([2-9]\d\d)[2-9]\d{6}$/.exec(phone) ?? [];
  return area !== undefined && !ELSEWHERE.has(area);
}
