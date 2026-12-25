// Real cities and landmarks, so maps and the globe have somewhere true to draw. They are only
// samples: which cities we launch in is private and comes from config.

import type { City, Place, PlaceKind } from '../shapes';

function city(id: number, name: string, countryCode: string, country: string, latitude: number, longitude: number): City {
  return { id, name, countryCode, country, latitude, longitude };
}

export const lisbon = city(2267057, 'Lisbon', 'PT', 'Portugal', 38.725, -9.15);
export const porto = city(2735943, 'Porto', 'PT', 'Portugal', 41.148, -8.611);
export const kyoto = city(1857910, 'Kyoto', 'JP', 'Japan', 35.021, 135.754);
export const osaka = city(1853909, 'Osaka', 'JP', 'Japan', 34.694, 135.501);
export const hanoi = city(1581130, 'Hanoi', 'VN', 'Vietnam', 21.024, 105.841);
export const oaxaca = city(3522507, 'Oaxaca', 'MX', 'Mexico', 17.06, -96.725);

export const sampleCities = [lisbon, porto, kyoto, osaka, hanoi, oaxaca];

function place(id: string, name: string, kind: PlaceKind, inCity: City, latitude: number, longitude: number): Place {
  return { id: `sample-place-${id}`, name, kind, city: inCity, latitude, longitude, photo: null };
}

export const belemTower = place('belem', 'Torre de Belém', 'sight', lisbon, 38.6916, -9.216);
export const jeronimos = place('jeronimos', 'Mosteiro dos Jerónimos', 'sight', lisbon, 38.6979, -9.2068);
export const castle = place('castle', 'Castelo de São Jorge', 'sight', lisbon, 38.7139, -9.1335);
export const tileMuseum = place('tiles', 'Museu Nacional do Azulejo', 'culture', lisbon, 38.7247, -9.1137);
export const senhoraDoMonte = place('monte', 'Miradouro da Senhora do Monte', 'outdoors', lisbon, 38.7191, -9.1328);
export const domLuisBridge = place('dom-luis', 'Ponte Luís I', 'sight', porto, 41.1399, -8.6094);
export const fushimiInari = place('fushimi', 'Fushimi Inari Taisha', 'worship', kyoto, 34.9671, 135.7727);
export const monteAlban = place('monte-alban', 'Monte Albán', 'sight', oaxaca, 17.0436, -96.7677);

export const samplePlaces = [
  belemTower,
  jeronimos,
  castle,
  tileMuseum,
  senhoraDoMonte,
  domLuisBridge,
  fushimiInari,
  monteAlban,
];
