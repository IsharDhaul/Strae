import type { Href } from 'expo-router';

import type { OnboardingStep } from '@/lib/shapes';

/** Where someone who closed the app part of the way through picks up again (R31). */
export const stepScreens: Record<Exclude<OnboardingStep, 'done'>, Href> = {
  name: '/name',
  home: '/home-area',
  'travels-for': '/travels-for',
  'with-and-pace': '/with-and-pace',
  'past-trips': '/photo-access',
  visibility: '/who-can-see',
};
