// The six answers to "What do you travel for?" and the places each one lights. The places come from
// the mock. They only light the globe: nothing about them is saved.

import type { City, TravelsFor } from '@/lib/shapes';

const spots = {
  oaxaca: ['Oaxaca', 17.0732, -96.7266],
  osaka: ['Osaka', 34.6937, 135.5023],
  lyon: ['Lyon', 45.764, 4.8357],
  penang: ['Penang', 5.4164, 100.3288],
  lima: ['Lima', -12.0464, -77.0428],
  kyoto: ['Kyoto', 35.0116, 135.7681],
  florence: ['Florence', 43.7696, 11.2558],
  cairo: ['Cairo', 30.0444, 31.2357],
  cusco: ['Cusco', -13.532, -71.9675],
  istanbul: ['Istanbul', 41.0082, 28.9784],
  berlin: ['Berlin', 52.52, 13.405],
  seoul: ['Seoul', 37.5665, 126.978],
  buenosAires: ['Buenos Aires', -34.6037, -58.3816],
  lisbon: ['Lisbon', 38.7223, -9.1393],
  hanoi: ['Hanoi', 21.0278, 105.8342],
  tbilisi: ['Tbilisi', 41.7151, 44.8271],
  laPaz: ['La Paz', -16.4897, -68.1193],
  krakow: ['Kraków', 50.0647, 19.945],
  azores: ['Azores', 37.7412, -25.6687],
  luangPrabang: ['Luang Prabang', 19.8856, 102.1347],
  lecce: ['Lecce', 40.3515, 18.175],
  hoChiMinh: ['Ho Chi Minh City', 10.8231, 106.6297],
  marrakech: ['Marrakech', 31.6295, -7.9811],
  mexicoCity: ['Mexico City', 19.4326, -99.1332],
  newYork: ['New York', 40.7128, -74.006],
  rome: ['Rome', 41.9028, 12.4964],
  tokyo: ['Tokyo', 35.6895, 139.6917],
} as const satisfies Record<string, readonly [name: string, latitude: number, longitude: number]>;

export type Spot = keyof typeof spots;

export function lit(spot: Spot): City {
  const [name, latitude, longitude] = spots[spot];
  // Not from our city list, so the ID is only told apart from the others here.
  const id = -1 - Object.keys(spots).indexOf(spot);
  return { id, name, latitude, longitude, country: '', countryCode: '', region: null, photo: null };
}

export const mostAnswers = 3;

export const answers: { value: TravelsFor; title: string; says: string; places: Spot[] }[] = [
  {
    value: 'food',
    title: 'Food',
    says: 'Markets, street stalls, one great dinner',
    places: ['oaxaca', 'osaka', 'lyon', 'penang', 'lima'],
  },
  {
    value: 'culture',
    title: 'Culture',
    says: 'Old streets, museums, music',
    places: ['kyoto', 'florence', 'cairo', 'cusco', 'istanbul'],
  },
  {
    value: 'nightlife',
    title: 'Nightlife',
    says: 'Late bars and somewhere to dance',
    places: ['berlin', 'seoul', 'buenosAires', 'lisbon'],
  },
  {
    value: 'budget',
    title: 'Budget trips',
    says: 'Far on very little',
    places: ['hanoi', 'tbilisi', 'laPaz', 'krakow'],
  },
  {
    value: 'slow',
    title: 'Slow travel',
    says: 'One place, a week, no list',
    places: ['azores', 'luangPrabang', 'lecce'],
  },
  {
    value: 'overland',
    title: 'Overland',
    says: 'Trains, ferries, long roads',
    places: ['istanbul', 'hoChiMinh', 'marrakech'],
  },
];
