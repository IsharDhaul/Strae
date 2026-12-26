import type { ReportReason } from '@/lib/shapes';

/** In the mock's order (5.8). The commonest comes first. */
export const reportReasons: { reason: ReportReason; label: string }[] = [
  { reason: 'wrong-place', label: 'It isn’t this place' },
  { reason: 'filmed-without-consent', label: 'Someone is filmed who didn’t agree' },
  { reason: 'copyright', label: 'Not theirs: taken from someone else' },
  { reason: 'unsafe', label: 'Unsafe or illegal' },
  { reason: 'other', label: 'Something else' },
];
