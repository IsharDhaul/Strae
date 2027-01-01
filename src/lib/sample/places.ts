// Real cities and landmarks, so maps and the globe have somewhere true to draw. They are only
// samples: which cities we launch in is private and comes from config.

import type { BestMonths, City, DayHours, OpeningHours, Place, PlaceKind } from '../shapes';
import { dayFromNow, samplePhoto } from './tools';

function city(id: number, name: string, region: string, countryCode: string, country: string, latitude: number, longitude: number): City {
  return { id, name, region, countryCode, country, latitude, longitude, photo: samplePhoto(name) };
}

export const lisbon = city(2267057, 'Lisbon', 'Lisbon', 'PT', 'Portugal', 38.725, -9.15);
export const porto = city(2735943, 'Porto', 'Porto', 'PT', 'Portugal', 41.148, -8.611);
export const kyoto = city(1857910, 'Kyoto', 'Kyoto', 'JP', 'Japan', 35.021, 135.754);
export const osaka = city(1853909, 'Osaka', 'Osaka', 'JP', 'Japan', 34.694, 135.501);
/** No photo, so the empty state gets seen. */
export const hanoi: City = { ...city(1581130, 'Hanoi', 'Hanoi', 'VN', 'Vietnam', 21.024, 105.841), photo: null };
export const oaxaca = city(3522507, 'Oaxaca', 'Oaxaca', 'MX', 'Mexico', 17.06, -96.725);
export const marrakech = city(2542997, 'Marrakech', 'Marrakesh-Safi', 'MA', 'Morocco', 31.634, -7.999);

export const sampleCities = [lisbon, porto, kyoto, osaka, hanoi, oaxaca];

/** For Kyoto. The other cities have none, so the page without it gets seen. */
export const sampleBestMonths: BestMonths = {
  months: [4, 11],
  why: 'Sample: mild days, with blossom in one and red leaves in the other',
  sourceUrl: 'https://example.com/sample-best-months',
  checkedOn: dayFromNow(-20),
};

const source: OpeningHours['source'] = { kind: 'venue', url: 'https://example.com/sample-hours' };
const always: OpeningHours = {
  always: true,
  weekly: null,
  seasons: [],
  exceptions: [],
  lastEntry: null,
  source: { kind: 'openstreetmap', url: null },
  checkedOn: dayFromNow(-12),
};
/** Made up: closed on Mondays, and shorter on one coming day. */
const museum = daytime([{ opens: '10:00', closes: '18:00' }]);

function daytime(open: DayHours): OpeningHours {
  return {
    always: false,
    weekly: { monday: [], tuesday: open, wednesday: open, thursday: open, friday: open, saturday: open, sunday: open },
    seasons: [],
    exceptions: [{ day: dayFromNow(40), hours: [{ opens: '10:00', closes: '14:00' }] }],
    lastEntry: 30,
    source,
    checkedOn: dayFromNow(-12),
  };
}

function place(
  id: string,
  name: string,
  kind: PlaceKind,
  inCity: City,
  latitude: number,
  longitude: number,
  neighborhood: string | null,
  description: string,
  hours: OpeningHours | null,
): Place {
  return {
    id: `sample-place-${id}`,
    name,
    kind,
    city: inCity,
    neighborhood,
    description: `Sample: ${description}`,
    latitude,
    longitude,
    photo: samplePhoto(id),
    hours,
  };
}

export const belemTower = place('belem', 'Torre de Belém', 'sight', lisbon, 38.6916, -9.216, 'Belém', 'a stone tower at the edge of the river', museum);
export const jeronimos = place('jeronimos', 'Mosteiro dos Jerónimos', 'sight', lisbon, 38.6979, -9.2068, 'Belém', 'a monastery with a carved cloister', museum);
/** Its hours are unknown, so its stop is marked "Hours not confirmed". */
export const castle = place('castle', 'Castelo de São Jorge', 'sight', lisbon, 38.7139, -9.1335, 'Castelo', 'castle walls with a view over the roofs', null);
export const tileMuseum = place('tiles', 'Museu Nacional do Azulejo', 'culture', lisbon, 38.7247, -9.1137, 'Beato', 'painted tiles in an old convent', museum);
export const senhoraDoMonte = place('monte', 'Miradouro da Senhora do Monte', 'outdoors', lisbon, 38.7191, -9.1328, 'Graça', 'a high viewpoint, good at sunset', always);
export const estrela = place('estrela', 'Jardim da Estrela', 'outdoors', lisbon, 38.7145, -9.1597, 'Estrela', 'a shady park with a bandstand', museum);
export const domLuisBridge = place('dom-luis', 'Ponte Luís I', 'sight', porto, 41.1399, -8.6094, 'Ribeira', 'an iron bridge you can walk across', always);
export const fushimiInari = place('fushimi', 'Fushimi Inari Taisha', 'worship', kyoto, 34.9671, 135.7727, 'Fushimi', 'red gates all the way up a hill', always);
export const monteAlban = place('monte-alban', 'Monte Albán', 'sight', oaxaca, 17.0436, -96.7677, null, 'ruins on a flattened hilltop', museum);

function bar(id: string, name: string, minimumAge: number, latitude: number, longitude: number, neighborhood: string, description: string): Place {
  return { ...place(id, name, 'nightlife', lisbon, latitude, longitude, neighborhood, description, null), minimumAge };
}

// Made up, so no real bar is named. Kept out of `samplePlaces`, which search and the clips draw on.
export const sampleBar = bar('bar', 'Sample Bar', 18, 38.7118, -9.1262, 'Alfama', 'small tables on the steps');
export const sampleWineBar = bar('wine-bar', 'Sample Wine Bar', 18, 38.7131, -9.129, 'Alfama', 'wine by the glass');
export const sampleJazzBar = bar('jazz-bar', 'Sample Jazz Bar', 18, 38.7139, -9.1452, 'Bairro Alto', 'a band most nights');
// As if the local rule were 21 there.
export const sampleClub = bar('club', 'Sample Club', 21, 38.7075, -9.1458, 'Cais do Sodré', 'a dance floor by the river');
export const sampleRooftop = bar('rooftop', 'Sample Rooftop', 21, 38.6968, -9.2031, 'Belém', 'drinks with a view of the river');
export const sampleLateBar = bar('late-bar', 'Sample Late Bar', 21, 38.7069, -9.1441, 'Cais do Sodré', 'open after everything else');
export const sampleNightlife = [sampleBar, sampleWineBar, sampleJazzBar, sampleClub, sampleRooftop, sampleLateBar];
/** It has no `minimumAge`: that is only for bars and clubs. */
export const sampleCasino = place('casino', 'Sample Casino', 'nightlife', lisbon, 38.7092, -9.1335, 'Baixa', 'card tables and slot machines', null);

/** A bar or club as someone under 18 receives it in their own group's trip. */
export const nameOnly = (bar: Place): Place => ({ ...bar, description: null, photo: null, hours: null, isNameOnly: true });

export const samplePlaces = [
  belemTower,
  jeronimos,
  castle,
  tileMuseum,
  senhoraDoMonte,
  estrela,
  domLuisBridge,
  fushimiInari,
  monteAlban,
];
