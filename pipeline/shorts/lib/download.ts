import { createWriteStream } from 'node:fs';
import { rename, rm, stat } from 'node:fs/promises';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';

import { footage } from '../config.ts';
import { ClipUnavailable, ServiceError, ShortsError } from './errors.ts';
import { fileExists } from './files.ts';

/** Saves one video, or one photo for pipeline/photos/. It gets its real name only once it is whole, so a broken download is never used. */
export async function downloadVideo(service: string, address: string, file: string, get: typeof fetch, kind: { name: string; type: string } = { name: 'video', type: 'video/' }): Promise<void> {
  if (fileExists(file)) return;
  const unfinished = `${file}.part`;
  let received = 0;
  try {
    const response = await get(address, { signal: AbortSignal.timeout(300_000) });
    if ([403, 404, 410].includes(response.status)) throw new ClipUnavailable(`${service} no longer has this ${kind.name}`);
    if (!response.ok || !response.body) throw new ServiceError(service, response.status);
    if (!response.headers.get('content-type')?.startsWith(kind.type)) throw new ClipUnavailable(`${service} sent something that is not a ${kind.name}`);
    const count = new Transform({
      transform(chunk: Buffer, _encoding, done) {
        received += chunk.length;
        done(received > footage.maxBytes ? new ClipUnavailable(`${service} sent a ${kind.name} that is too big`) : null, chunk);
      },
    });
    await pipeline(Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0]), count, createWriteStream(unfinished));
    const expected = Number(response.headers.get('content-length') ?? received);
    if (received === 0 || (await stat(unfinished)).size !== expected) throw new ServiceError(service, undefined);
    await rename(unfinished, file);
  } catch (error) {
    await rm(unfinished, { force: true });
    throw error instanceof ShortsError ? error : new ServiceError(service, undefined);
  }
}
