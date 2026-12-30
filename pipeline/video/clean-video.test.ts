// Runs the app's own Swift code on made-up videos. It needs a Mac with Xcode, so GitHub skips it. Run it
// on a Mac after changing modules/clean-video/.

import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execute = promisify(execFile);
const run = (program: string, args: string[]) => execute(program, args, { timeout: 60_000 });
const path = (name: string) => fileURLToPath(new URL(name, import.meta.url));

type Look = {
  width: number;
  height: number;
  seconds: number;
  /** Null with no sound at all */
  loudest: number | null;
  transfer: string;
  /** Red, green and blue at the top, bottom, left and right */
  colors: number[][];
  isClean: boolean;
  clues: string[];
};

const sizes = {
  landscape: [1280, 720],
  turned: [720, 1280],
  upright: [1080, 1920],
  hdr: [1080, 1920],
  silent: [1280, 720],
};

test('a cleaned video', { skip: process.platform !== 'darwin' && 'needs a Mac' }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'clean-video-'));
  t.after(() => rmSync(folder, { recursive: true }));
  const tool = join(folder, 'tool');
  await run('swiftc', ['-O', path('../../modules/clean-video/ios/CleanVideo.swift'), path('clean-video/main.swift'), '-o', tool]);
  const look = async (file: string): Promise<Look> => JSON.parse((await run(tool, ['look', file])).stdout);

  await Promise.all(
    Object.entries(sizes).map(([kind, [width, height]]) =>
      t.test(`${kind}: no location, same direction, colors and sound`, async () => {
        const [from, to] = [join(folder, `${kind}.mov`), join(folder, `${kind}.mp4`)];
        await run(tool, ['make', kind, from]);
        await run(tool, ['clean', from, '1.5', '7', to]);
        const [before, after] = await Promise.all([look(from), look(to)]);

        assert.ok(!before.isClean && before.clues.includes('mebx') && before.clues.includes('location'), 'the test video has a location');
        assert.ok(after.isClean);
        assert.deepEqual(after.clues, []);
        assert.deepEqual([after.width, after.height], [width, height]);
        assert.ok(Math.abs(after.seconds - 5.5) < 0.1);
        assert.equal(after.transfer, 'ITU_R_709_2');
        assert.equal(before.loudest === null, kind === 'silent');
        if (before.loudest === null) assert.equal(after.loudest, null);
        else assert.ok(after.loudest! > before.loudest / 2);
        before.colors.flat().forEach((value, index) => {
          assert.ok(Math.abs(value - after.colors.flat()[index]) < 25, `${before.colors} became ${after.colors}`);
        });
      }),
    ),
  );

  await t.test('a trim outside the video, or a file that is not one, leaves nothing behind', async () => {
    const [to, notVideo] = [join(folder, 'none.mp4'), path('saved/video-ready.json')];
    await assert.rejects(run(tool, ['clean', join(folder, 'silent.mov'), '9', '20', to]));
    await assert.rejects(run(tool, ['clean', notVideo, '0', '5', to]));
    assert.ok(!existsSync(to));
  });
});
