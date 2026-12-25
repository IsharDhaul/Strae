import assert from 'node:assert/strict';
import { test } from 'node:test';

import { checkRequest } from '../supabase/functions/removal-request/request.ts';

const image = {
  kind: 'intimate-image',
  signature: 'Sam Sample',
  email: 'sam@example.com',
  clip_location: 'A clip by @sample',
  good_faith: 'yes',
};
const copyright = { ...image, kind: 'copyright', original_work: 'My photo', accurate: 'yes' };

test('accepts a request with only what the law asks for', () => {
  assert.equal(checkRequest(image).ok, true);
  assert.equal(checkRequest(copyright).ok, true);
});

test('refuses a request that leaves out something the law asks for', () => {
  for (const [form, needed] of [
    [image, ['signature', 'email', 'clip_location', 'good_faith']],
    [copyright, ['signature', 'email', 'clip_location', 'good_faith', 'original_work', 'accurate']],
  ] as const) {
    for (const name of needed) {
      const checked = checkRequest({ ...form, [name]: ' ' });
      assert.equal(checked.ok, false, `${form.kind} without ${name}`);
      assert.equal(!checked.ok && checked.problems.length, 1);
    }
  }
});

test('refuses an unknown kind, an unfinished email and overlong text', () => {
  assert.equal(checkRequest(null).ok, false);
  assert.equal(checkRequest({ ...image, kind: 'other' }).ok, false);
  assert.equal(checkRequest({ ...image, email: 'sam@' }).ok, false);
  assert.equal(checkRequest({ ...image, details: 'a'.repeat(2001) }).ok, false);
});

test('keeps the under-18 answer, and nothing the form does not ask for', () => {
  const checked = checkRequest({ ...image, shows_minor: 'yes', outcome: 'removed' });
  assert.ok(checked.ok);
  assert.equal(checked.request.shows_minor, true);
  assert.equal('outcome' in checked.request, false);
});
