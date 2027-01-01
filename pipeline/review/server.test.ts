import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { request } from 'node:http';
import { test, type TestContext } from 'node:test';

import { plainWords } from './page/rules.ts';
import { startServer } from './server.ts';

const env = { EXPO_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321', EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'public-key', SUPABASE_SECRET_KEY: 'secret-key' };

type Sent = { method: string; path: string; headers: Record<string, string>; body: any };

/** Our server, with a stand-in for Supabase that gives a new login each time. */
async function setUp(t: TestContext) {
  const world = {
    sent: [] as Sent[],
    isReviewer: true,
    expiresIn: 3600,
    /** Answers to give instead, by path. */
    instead: {} as Record<string, () => Response>,
  };
  let logins = 0;
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
  t.mock.method(globalThis, 'fetch', async (input: URL, init: RequestInit) => {
    assert.equal(input.origin, env.EXPO_PUBLIC_SUPABASE_URL);
    const path = input.pathname + (input.pathname.startsWith('/auth') ? input.search : '');
    world.sent.push({ method: init.method!, path, headers: init.headers as Record<string, string>, body: init.body ? JSON.parse(init.body as string) : null });
    if (world.instead[path]) return world.instead[path]();
    if (path === '/auth/v1/otp') return json({});
    if (path === '/auth/v1/logout?scope=local') return new Response(null, { status: 204 });
    if (path === '/auth/v1/verify' || path.startsWith('/auth/v1/token')) {
      logins += 1;
      return json({ access_token: `access-${logins}`, refresh_token: `refresh-${logins}`, expires_in: world.expiresIn });
    }
    if (path === '/functions/v1/review-clip') return world.isReviewer ? json({ count: 0, clips: [], secondsLeft: 3600 }) : json({ error: 'not allowed' }, 403);
    if (path === '/functions/v1/play-clip') return json({ video: 'v', picture: 'p', secondsLeft: 3600 });
    if (path === '/rest/v1/clips') return json([{ id: 'live-one' }]);
    throw new Error(`Nobody expected ${path}`);
  });
  const { server, address } = await startServer(env, false, 0);
  t.after(() => server.close());
  const { host } = new URL(address);

  const send = (method: string, path: string, headers: Record<string, string> = {}, body = '{}') =>
    new Promise<{ status: number; headers: Record<string, unknown>; text: string }>((resolve, reject) => {
      const asked = request(`${address}${path}`, { method, headers: { host, ...headers } }, (answer) => {
        let text = '';
        answer.on('data', (part) => (text += part)).on('end', () => resolve({ status: answer.statusCode!, headers: answer.headers, text }));
      });
      asked.on('error', reject);
      asked.end(method === 'POST' ? body : undefined);
    });
  const ours = { origin: address, 'content-type': 'application/json' };
  const ask = async (path: string, body: object = {}) => {
    const { status, text } = await send('POST', `/api/${path}`, ours, JSON.stringify(body));
    return { status, body: JSON.parse(text) };
  };
  const signIn = () => ask('sign-in', { email: 'me@example.com', code: '123456' });
  return { world, send, ask, signIn, ours, address, port: new URL(address).port };
}
const paths = (sent: Sent[]) => sent.map(({ path }) => path);

test('only our own page gets an answer', async (t) => {
  const { world, send, signIn, ours, address, port } = await setUp(t);
  await signIn();
  world.sent.length = 0;
  const approve = JSON.stringify({ action: 'approve' });
  for (const headers of [
    { 'content-type': 'application/json' },
    { ...ours, origin: 'https://example.com' },
    { ...ours, origin: 'null' },
    { ...ours, origin: `http://localhost:${port}` },
    { ...ours, origin: `${address}0` },
    { ...ours, host: `example.com:${port}` },
    { ...ours, host: `localhost:${port}` },
    { ...ours, 'content-type': 'text/plain' },
  ] as Record<string, string>[]) {
    assert.equal((await send('POST', '/api/review', headers, approve)).status, 403, JSON.stringify(headers));
  }
  for (const method of ['PUT', 'DELETE', 'OPTIONS']) assert.equal((await send(method, '/api/review', ours, approve)).status, 403, method);
  assert.equal((await send('GET', '/', { host: 'example.com' })).status, 403);
  assert.equal((await send('GET', '/api/review')).status, 404);
  assert.deepEqual(world.sent, []);
  assert.equal((await send('POST', '/api/review', ours, approve)).status, 200);
});

test('serves its own four files and nothing else', async (t) => {
  const { send } = await setUp(t);
  for (const path of ['/', '/style.css', '/page.ts', '/rules.ts']) {
    const { status, headers } = await send('GET', path);
    assert.equal(status, 200, path);
    assert.match(String(headers['content-security-policy']), /default-src 'none'.*script-src 'self'.*frame-ancestors 'none'/);
  }
  assert.doesNotMatch((await send('GET', '/rules.ts')).text, /^import type|: string\[\]/m);
  for (const path of ['/server.ts', '/../../.env', '/%2e%2e/%2e%2e/.env', '/toString', '/page']) assert.equal((await send('GET', path)).status, 404, path);
});

test('the page has no way to put saved text in as HTML', () => {
  const page = readFileSync(new URL('./page/page.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(page, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|setHTML|DOMParser/);
});

test('signs in with the publishable key, makes no account, and never shows the login', async (t) => {
  const { world, ask, signIn } = await setUp(t);
  assert.deepEqual((await ask('state')).body, { isSignedIn: false, isReal: false });
  assert.deepEqual((await ask('code', { email: ' me@example.com ' })).body, { done: true });
  assert.deepEqual(world.sent[0].body, { email: 'me@example.com', create_user: false });
  const answers = [await signIn(), await ask('state'), await ask('review', { action: 'list' }), await ask('live'), await ask('play', { clipId: 'x' })];
  assert.ok(answers.every(({ status }) => status === 200));
  assert.doesNotMatch(JSON.stringify(answers), /access-|refresh-|me@example/);
  assert.ok(world.sent.every(({ headers }) => headers.apikey === 'public-key'));
  assert.doesNotMatch(JSON.stringify(world.sent), /secret-key/);
  assert.equal(world.sent.at(-1)!.headers.Authorization, 'Bearer access-1');
});

test('someone who is not a reviewer is signed out here only, and sees no clips', async (t) => {
  const { world, ask, signIn } = await setUp(t);
  world.isReviewer = false;
  assert.deepEqual(await signIn(), { status: 400, body: { error: 'not a reviewer' } });
  assert.deepEqual(paths(world.sent), ['/auth/v1/verify', '/functions/v1/review-clip', '/auth/v1/logout?scope=local']);
  assert.equal(world.sent.at(-1)!.headers.Authorization, 'Bearer access-1');
  for (const path of ['review', 'live', 'play']) assert.equal((await ask(path, { clipId: 'x' })).body.error, 'signed out', path);
  assert.equal((await ask('state')).body.isSignedIn, false);
});

test('every way of signing out ends only this login', async (t) => {
  const { world, ask, signIn } = await setUp(t);
  await signIn();
  await ask('sign-out');
  await signIn();
  await signIn();
  world.isReviewer = false;
  assert.equal((await ask('review', { action: 'list' })).body.error, 'not a reviewer', 'taken off the list while signed in');
  await signIn();
  world.isReviewer = true;
  await signIn();
  world.instead['/rest/v1/clips'] = () => new Response('{}', { status: 401 });
  assert.equal((await ask('live')).body.error, 'signed out', 'the login was refused');
  const ended = world.sent.filter(({ path }) => path.includes('logout'));
  assert.deepEqual(ended.map(({ path }) => path), Array(5).fill('/auth/v1/logout?scope=local'));
  assert.deepEqual(ended.map(({ headers }) => headers.Authorization), [1, 2, 3, 4, 5].map((n) => `Bearer access-${n}`));
});

test('a login is forgotten here even when Supabase can’t be told', async (t) => {
  const { world, ask, signIn } = await setUp(t);
  await signIn();
  world.instead['/auth/v1/logout?scope=local'] = () => {
    throw new Error('offline');
  };
  assert.equal((await ask('sign-out')).status, 200);
  assert.equal((await ask('state')).body.isSignedIn, false);
});

test('a login that is about to end is renewed once, also for two requests together', async (t) => {
  const { world, ask, signIn } = await setUp(t);
  world.expiresIn = 30;
  // Signing in asks for the list, and that already renews it.
  world.instead['/functions/v1/review-clip'] = () => new Response('{"error":"failed"}', { status: 500 });
  await signIn();
  delete world.instead['/functions/v1/review-clip'];
  world.sent.length = 0;
  world.expiresIn = 3600;
  const both = await Promise.all([ask('review', { action: 'list' }), ask('review', { action: 'list' })]);
  assert.ok(both.every(({ status }) => status === 200));
  assert.equal(paths(world.sent).filter((path) => path.includes('refresh_token')).length, 1);
  assert.equal(world.sent.at(-1)!.headers.Authorization, 'Bearer access-3');
});

test('a login that can’t be renewed asks to sign in again', async (t) => {
  const { world, ask, signIn } = await setUp(t);
  await signIn();
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 2 * 3600_000 });
  world.instead['/auth/v1/token?grant_type=refresh_token'] = () => new Response('{}', { status: 400 });
  assert.equal((await ask('review', { action: 'list' })).body.error, 'signed out');
  assert.equal((await ask('state')).body.isSignedIn, false);
});

test('live clips are named column by column, newest first, never who reviewed them', async (t) => {
  const { world, ask, signIn } = await setUp(t);
  await signIn();
  const calls: URL[] = [];
  const mocked = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', (input: URL, init: RequestInit) => (calls.push(input), mocked(input, init)));
  assert.deepEqual((await ask('live', { skip: 20 })).body, { clips: [{ id: 'live-one' }] });
  const query = calls[0].searchParams;
  assert.equal(query.get('status'), 'eq.live');
  assert.equal(query.get('order'), 'published_at.desc,id.desc');
  assert.equal(query.get('offset'), '20');
  assert.doesNotMatch(query.get('select')!, /\*|reviewed_by/);
  assert.equal(world.sent.at(-1)!.headers.Authorization, 'Bearer access-1');
});

test('what goes wrong has plain words, and nothing of the service’s own', async (t) => {
  const { world, ask, signIn } = await setUp(t);
  const fail = (path: string, status: number, body: object) => (world.instead[path] = () => new Response(JSON.stringify(body), { status }));
  fail('/auth/v1/otp', 422, { msg: 'Signups not allowed for otp' });
  assert.equal((await ask('code', { email: 'x@example.com' })).body.error, 'no account');
  fail('/auth/v1/otp', 429, {});
  assert.equal((await ask('code', { email: 'x@example.com' })).body.error, 'too many codes');
  fail('/auth/v1/verify', 403, { msg: 'Token has expired' });
  assert.equal((await signIn()).body.error, 'wrong code');
  delete world.instead['/auth/v1/verify'];
  await signIn();
  fail('/functions/v1/review-clip', 409, { error: 'not in review' });
  assert.deepEqual(await ask('review', { action: 'approve' }), { status: 409, body: { error: 'not in review' } });
  fail('/functions/v1/review-clip', 503, { message: 'internal address' });
  assert.deepEqual((await ask('review', { action: 'list' })).body, { error: 'failed' });
  for (const error of ['no account', 'too many codes', 'wrong code', 'not a reviewer', 'signed out']) {
    assert.notEqual(plainWords(error), plainWords('failed'), error);
  }
});

test('only a database on this computer, unless --real is added', async () => {
  const real = { ...env, EXPO_PUBLIC_SUPABASE_URL: 'https://sample.supabase.co' };
  assert.throws(() => startServer(real, false, 0), /needs --real/);
  assert.throws(() => startServer(env, true, 0), /leave out --real/);
});
