import assert from 'node:assert/strict';
import { test } from 'node:test';

import { personIdIn } from './links';

const id = '3f0c2a1e-9b7d-4c56-8e21-0a1b2c3d4e5f';

test('a friend link gives the person', () => {
  assert.equal(personIdIn(`strae://person/${id}`), id);
  assert.equal(personIdIn(`/person/${id}`), id);
  assert.equal(personIdIn(`person/${id}/`), id);
  assert.equal(personIdIn(`strae://person/${id}?from=share`), id);
});

test('any other link gives nothing', () => {
  for (const link of ['strae://person/', 'strae://person/sam', `strae://creator/${id}`, `strae://person/${id}/clips`, 'strae://invite/abc', '/friends']) {
    assert.equal(personIdIn(link), null, link);
  }
});
