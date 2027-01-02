import assert from 'node:assert/strict';
import { test } from 'node:test';

import { bookingLinks, type Bookings } from '../../supabase/functions/_shared/booking-links.ts';

const ID = '00000000-0000-4000-8000-00000000000';

/** Stands in for the database, and notes what it was asked. */
function fake(answers: Partial<Bookings> = {}) {
  const asked: unknown[] = [];
  const bookings: Bookings = {
    whoIsAsking: async () => 'me',
    find: async (...args) => (asked.push(args), []),
    saveTap: async (...args) => (asked.push(args), true),
    ...answers,
  };
  return { asked, ask: (body: unknown) => bookingLinks(typeof body === 'string' ? body : JSON.stringify(body), bookings) };
}

test('asks for a trip or a place as the person who is signed in, whoever the request names', async () => {
  const { asked, ask } = fake();
  assert.deepEqual(await ask({ tripId: `${ID}1`, person: 'someone else' }), { status: 200, body: { links: [] } });
  await ask({ placeId: `${ID}2` });
  assert.deepEqual(asked, [['me', { tripId: `${ID}1` }], ['me', { placeId: `${ID}2` }]]);
});

test('saves a tap on a stop or a place', async () => {
  const { asked, ask } = fake();
  assert.equal((await ask({ tapped: { linkId: `${ID}3`, stopId: `${ID}4` } })).status, 200);
  await ask({ tapped: { linkId: `${ID}3` } });
  assert.deepEqual(asked, [['me', `${ID}3`, `${ID}4`], ['me', `${ID}3`, null]]);
});

test('says no to nobody, to nonsense and to a link that is not theirs, and never why something broke', async () => {
  assert.equal((await fake({ whoIsAsking: async () => null }).ask({ tripId: `${ID}1` })).status, 401);
  for (const body of ['', 'null', '[]', {}, { tripId: 'x' }, { tapped: { linkId: `${ID}3`, stopId: 'x' } }]) {
    const { asked, ask } = fake();
    assert.equal((await ask(body)).status, 400);
    assert.deepEqual(asked, []);
  }
  assert.equal((await fake({ saveTap: async () => false }).ask({ tapped: { linkId: `${ID}3` } })).status, 404);
  const broken = fake({ find: async () => { throw new Error('secret'); } });
  assert.deepEqual(await broken.ask({ tripId: `${ID}1` }), { status: 500, body: { error: 'failed' } });
});
