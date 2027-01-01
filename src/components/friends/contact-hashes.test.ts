import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';

import { hashNumbers, sha256Hex, withCountryCode } from './contact-hashes';

const nodeHash = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');

test('SHA-256 matches the published answers', () => {
  assert.equal(sha256Hex(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

test('SHA-256 matches Node for every length around a block', () => {
  for (let length = 0; length <= 200; length += 1) {
    const text = Array.from({ length }, (_, at) => String((at * 7 + length) % 10)).join('');
    assert.equal(sha256Hex(text), nodeHash(text), `length ${length}`);
  }
});

test('a number is hashed the way the database hashes a confirmed one', () => {
  // The same as encode(sha256(convert_to('+12025550104', 'UTF8')), 'hex') in match_contacts.
  assert.deepEqual(hashNumbers(['(202) 555-0104']), [nodeHash('+12025550104')]);
});

test('numbers are read with their country code', () => {
  assert.equal(withCountryCode('(202) 555-0104'), '+12025550104');
  assert.equal(withCountryCode('202.555.0104'), '+12025550104');
  assert.equal(withCountryCode('1 202 555 0104'), '+12025550104');
  assert.equal(withCountryCode('+1 202-555-0104'), '+12025550104');
  assert.equal(withCountryCode(' +44 20 7946 0958 '), '+442079460958');
  assert.equal(withCountryCode('011 44 20 7946 0958'), '+442079460958');
  assert.equal(withCountryCode('202-555-0104 ext. 12'), '+12025550104');
  assert.equal(withCountryCode('202-555-0104;12'), '+12025550104');
});

test('anything that is not a whole number is left out', () => {
  for (const written of ['', '911', '555-0104', '72345', '+123', '022 555 0104', '1 122 555 0104', 'no number', '+0 202 555 0104']) {
    assert.equal(withCountryCode(written), null, written);
  }
});

test('the same number written twice is hashed once', () => {
  const hashes = hashNumbers(['(202) 555-0104', '+1 202 555 0104', '12025550104', '415-555-0132', 'ext']);
  assert.deepEqual(hashes, [nodeHash('+12025550104'), nodeHash('+14155550132')]);
});

test('letters outside plain text are refused, so a hash is never silently wrong', () => {
  assert.throws(() => sha256Hex('é'));
});
