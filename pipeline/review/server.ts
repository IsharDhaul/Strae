// The page our reviewers use, on this computer only. Start it with "npm run review" and open the address it prints.
//
//   npm run review              the private database on this computer
//   npm run review -- --real    the real one

import { readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { stripTypeScriptTypes } from 'node:module';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

import { printable, ShortsError } from '../shorts/lib/errors.ts';
import { readSetting } from '../shorts/lib/settings.ts';
import { projectAddress } from '../video/database.ts';
import { Backend, type Reply } from './backend.ts';
import { HOST, isOurs, safeHeaders } from './guard.ts';

const PORT = 4380;
const MAX_BODY = 20_000;
const PAGE = join(import.meta.dirname, 'page');

// The browser gets the scripts without their types. Nothing outside this list is ever served.
const files: Record<string, { name: string; type: string }> = {
  '/': { name: 'index.html', type: 'text/html' },
  '/style.css': { name: 'style.css', type: 'text/css' },
  '/page.ts': { name: 'page.ts', type: 'text/javascript' },
  '/rules.ts': { name: 'rules.ts', type: 'text/javascript' },
};

export function startServer(env: NodeJS.ProcessEnv, isReal: boolean, port = PORT): Promise<{ server: Server; backend: Backend; address: string }> {
  // Only these two settings. .env has the secret key as well, and nothing here may use it.
  const backend = new Backend({ address: projectAddress(env, isReal), publishableKey: readSetting(env, 'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY') });
  const server = createServer((request, response) => {
    void answer(request).then(({ status, type, body }) => {
      response.writeHead(status, { ...safeHeaders, 'Content-Type': `${type}; charset=utf-8` });
      response.end(body);
    });
  });

  async function answer(request: IncomingMessage): Promise<{ status: number; type: string; body: string }> {
    const json = ({ status, body }: Reply) => ({ status, type: 'application/json', body: JSON.stringify(body) });
    try {
      const { port: ours } = server.address() as AddressInfo;
      if (!isOurs(request.method, request.headers, ours)) return json({ status: 403, body: { error: 'not from this page' } });
      const path = request.url ?? '';
      if (request.method === 'GET') {
        if (!Object.hasOwn(files, path)) return json({ status: 404, body: { error: 'not found' } });
        const { name, type } = files[path];
        const text = readFileSync(join(PAGE, name), 'utf8');
        return { status: 200, type, body: name.endsWith('.ts') ? stripTypeScriptTypes(text) : text };
      }
      const body = await readBody(request);
      if (!body) return json({ status: 400, body: { error: 'bad request' } });
      const reply = path.startsWith('/api/') ? await backend.answer(path.slice(5), body) : null;
      if (path === '/api/state' && reply) Object.assign(reply.body, { isReal });
      return json(reply ?? { status: 404, body: { error: 'not found' } });
    } catch (error) {
      console.error('Could not answer the page:', printable(error, env));
      return json({ status: 500, body: { error: 'failed' } });
    }
  }

  return new Promise((resolve, reject) => {
    server.once('error', (error: NodeJS.ErrnoException) =>
      reject(error.code === 'EADDRINUSE' ? new ShortsError('The review page is already running in another terminal.') : error),
    );
    server.listen(port, HOST, () => resolve({ server, backend, address: `http://${HOST}:${(server.address() as AddressInfo).port}` }));
  });
}

async function readBody(request: IncomingMessage): Promise<Record<string, unknown> | null> {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of request as AsyncIterable<Buffer>) {
    size += part.length;
    if (size > MAX_BODY) return null;
    parts.push(part);
  }
  try {
    const body: unknown = JSON.parse(Buffer.concat(parts).toString('utf8'));
    return typeof body === 'object' && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

if (import.meta.main) {
  try {
    const { values } = parseArgs({ options: { real: { type: 'boolean', default: false } } });
    const { backend, address } = await startServer(process.env, values.real);
    console.log(`Review page, on ${values.real ? 'the REAL database' : 'your private database'}: ${address}`);
    console.log('Open it in Safari. Press Control-C here to stop it, which also signs you out.');
    // npm passes Control-C on, so it comes twice. The second one must not stop the sign-out halfway.
    let isStopping = false;
    for (const signal of ['SIGINT', 'SIGTERM'] as const) {
      process.on(signal, () => {
        if (isStopping) return;
        isStopping = true;
        void backend.signOut().finally(() => process.exit(0));
      });
    }
  } catch (error) {
    console.error(printable(error, process.env));
    process.exitCode = 1;
  }
}
