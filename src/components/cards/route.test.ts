import assert from 'node:assert/strict';
import { test } from 'node:test';

import { barcodeOf, cityCode, routeOf, routeText } from './route';

const boston = { name: 'Boston', latitude: 42.36, longitude: -71.06 };
const tokyo = { name: 'Tokyo', latitude: 35.69, longitude: 139.69 };
const kyoto = { name: 'Kyoto', latitude: 35.01, longitude: 135.77 };
const osaka = { name: 'Osaka', latitude: 34.69, longitude: 135.5 };

test('off, the card starts at the trip’s first city', () => {
  const route = routeOf([tokyo, kyoto, osaka], boston, false);
  assert.equal(route.from, tokyo);
  assert.equal(route.to, osaka);
  assert.deepEqual(route.via, [kyoto]);
});

test('off, the starting city is nowhere on the card, not even in the barcode', () => {
  const route = routeOf([tokyo, kyoto, osaka], boston, false);
  assert.equal(JSON.stringify(route).includes('Boston'), false);
  assert.equal(routeText(route), 'TOK-KYO-OSA');
});

test('off, the miles leave out the way from home and back', () => {
  const off = routeOf([tokyo, kyoto, osaka], boston, false).miles ?? 0;
  const on = routeOf([tokyo, kyoto, osaka], boston, true).miles ?? 0;
  // Tokyo to Kyoto to Osaka is about 260 miles. From Boston and back adds over 13,000.
  assert.ok(off > 200 && off < 320, `${off}`);
  assert.ok(on > off + 13000, `${on}`);
});

test('on, the card starts where they lived then', () => {
  const route = routeOf([tokyo, kyoto, osaka], boston, true);
  assert.equal(route.from, boston);
  assert.equal(route.to, osaka);
  assert.deepEqual(route.via, [tokyo, kyoto]);
  assert.equal(routeText(route), 'BOS-TOK-KYO-OSA');
});

test('on, but the phone doesn’t know where they lived: the same as off', () => {
  assert.deepEqual(routeOf([tokyo, osaka], null, true), routeOf([tokyo, osaka], null, false));
});

test('a trip to one city, off, has no from and no miles', () => {
  const route = routeOf([tokyo], boston, false);
  assert.equal(route.from, null);
  assert.equal(route.miles, null);
  assert.equal(routeText(route), 'TOK');
});

test('city codes are three letters from the name', () => {
  assert.equal(cityCode('Tokyo'), 'TOK');
  assert.equal(cityCode('New York'), 'NYO');
  assert.equal(cityCode('São Paulo'), 'SPA');
  assert.equal(cityCode('Rio de Janeiro'), 'RDJ');
  assert.equal(cityCode('Xi'), 'XIX');
  assert.equal(cityCode('東京'), '---');
});

test('the barcode is Code 39: nine stripes a character, three of them wide, with a narrow gap between', () => {
  const widths = barcodeOf('A');
  // *, A, *: three characters of nine stripes, and the two gaps between them.
  assert.equal(widths.length, 3 * 9 + 2);
  const star = widths.slice(0, 9);
  const letter = widths.slice(10, 19);
  assert.deepEqual(star, [1, 3, 1, 1, 3, 1, 3, 1, 1]);
  assert.deepEqual(letter, [3, 1, 1, 1, 1, 3, 1, 1, 3]);
  assert.equal(widths[9], 1);
  assert.deepEqual(widths.slice(20), star);
});

test('the barcode holds the route and nothing else', () => {
  // Small letters become capitals, and anything Code 39 can't say is left out.
  assert.deepEqual(barcodeOf('tok-osa#42!'), barcodeOf('TOK-OSA42'));
  const perCharacter = 10;
  assert.equal(barcodeOf('TOK-KYO-OSA').length, ('*TOK-KYO-OSA*'.length) * perCharacter - 1);
});
