import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { finalCheck, quickClip, styled, video } from '../config.ts';
import { runFfmpeg } from '../lib/ffmpeg.ts';
import { drawVideo } from '../lib/remotion.ts';
import { valuesOf } from '../stages/final-check.ts';
import { FONTS, middle, smallWordmark, textArea } from './layout.ts';

const FRAMES = 15;
/** Curved and slanted letters stick out a little on each side. */
const EDGE = 6;
const LONG_CITY = 'San Cristóbal de las Casas y Santiago de los Caballeros';
const WORDS = 'Watch the wide warm water move away, mile by mile, my friend';

/**
 * Draws the words over a clip that is black and then white, and then a shot with nothing on it. Measures
 * parts of a frame. One video for all of it, because starting Remotion is the slow part.
 */
async function draw(text: string | null, cityLabel: string | null, isStyled = false) {
  const root = mkdtempSync(join(tmpdir(), 'draw-'));
  const folder = join(root, 'served');
  mkdirSync(folder);
  for (const font of Object.values(FONTS)) copyFileSync(join(import.meta.dirname, '../../../assets/fonts', font), join(folder, font));
  const colors = ['black', 'white', 'black'].flatMap((color) => ['-f', 'lavfi', '-t', String(FRAMES / video.fps), '-i', `color=${color}:size=${video.width}x${video.height}:rate=${video.fps}`]);
  const encode = ['-map', '[v]', '-pix_fmt', 'yuv420p'];
  await runFfmpeg([...colors.slice(0, 12), '-filter_complex', '[0:v][1:v]concat=n=2:v=1[v]', ...encode, join(folder, 'shot-1.mp4')]);
  await runFfmpeg([...colors.slice(12), '-filter_complex', '[0:v]null[v]', ...encode, join(folder, 'shot-2.mp4')]);
  const file = join(root, 'drawn.mp4');
  const shots = [{ file: 'shot-1.mp4', frames: 2 * FRAMES, text }, { file: 'shot-2.mp4', frames: FRAMES, text: null }];
  await drawVideo({ props: { shots, endCardFrames: isStyled ? 0 : 1, cityLabel, isStyled }, folder, bundleFolder: join(root, 'bundle'), file });
  const measure = async (value: 'YMAX' | 'YMIN', part: 'black' | 'white' | 'empty' | 'first', x: number, y: number, right: number, bottom: number) => {
    const frame = part === 'first' ? 0 : FRAMES * (['black', 'white', 'empty'].indexOf(part) + 1) - 1;
    const filter = `select='eq(n,${frame})',crop=${right - x}:${bottom - y}:${x}:${y},signalstats,metadata=print`;
    return valuesOf(await runFfmpeg(['-v', 'info', '-nostats', '-i', file, '-vf', filter, '-f', 'null', '-']), value, 1)[0];
  };
  return { file, measure, clean: () => rmSync(root, { recursive: true }) };
}

const canDraw = existsSync(join(import.meta.dirname, '../../node_modules/.remotion')) && spawnSync('ffmpeg', ['-version']).status === 0;
test('a long city that wraps, above the longest words, stays inside the text area', { skip: canDraw ? false : "FFmpeg or Remotion's browser is not here" }, async () => {
  assert.equal(WORDS.length, quickClip.maxTextLength);
  const { width, height } = video;
  const { left, right, top, bottom } = textArea;
  // One after the other, because both write to the same build cache.
  const full = await draw(WORDS, LONG_CITY);
  const alone = await draw(null, 'New York');

  for (const { measure } of [full, alone]) {
    assert.ok((await measure('YMAX', 'black', left, top, right, bottom)) > 180, 'the words are there');
    for (const [x, y, x2, y2] of [[0, 0, left - EDGE, height], [right + EDGE, 0, width, height], [0, 0, width, top], [0, bottom, width, height]]) {
      const brightest = await measure('YMAX', 'black', x, y, x2, y2);
      assert.ok(brightest < 40, `${brightest} is drawn outside, from ${x},${y}`);
    }
    assert.ok((await measure('YMAX', 'empty', 0, 0, width, height)) < 40, 'only the first shot has a label');
  }
  // A label alone is one small line at the bottom of the area.
  assert.ok((await alone.measure('YMAX', 'black', left, top, right, bottom - 50)) < 40);
  // The final check compares these rows with the clip, so not even the shade may reach them.
  assert.ok((await full.measure('YMIN', 'white', 0, 0, width, finalCheck.wordlessTop)) > 225, 'the shade reaches the top');
  for (const { clean } of [full, alone]) clean();
});

test('the words of a style are there at once, in the middle, and the small wordmark ends it', { skip: canDraw ? false : "FFmpeg or Remotion's browser is not here" }, async () => {
  const { width, height } = video;
  const { left, right } = middle;
  // The longest city, and six long words. The wordmark starts after the first frame.
  assert.ok(styled.wordmarkSeconds * video.fps < 3 * FRAMES);
  const { measure, clean } = await draw('Everything worthwhile happens somewhere past midnight', LONG_CITY, true);
  const wordsEnd = smallWordmark.bottom - smallWordmark.line;
  assert.ok((await measure('YMAX', 'first', left, finalCheck.wordlessTop, right, wordsEnd)) > 180, 'the words are there in the first frame');
  for (const [x, y, x2, y2] of [[0, 0, left - EDGE, height], [right + EDGE, 0, width, height], [0, 0, width, finalCheck.wordlessTop], [0, smallWordmark.bottom, width, height]]) {
    const brightest = await measure('YMAX', 'first', x, y, x2, y2);
    assert.ok(brightest < 40, `${brightest} is drawn outside, from ${x},${y}`);
  }
  assert.ok((await measure('YMIN', 'white', 0, 0, width, finalCheck.wordlessTop)) > 225, 'the shade reaches the top');
  assert.ok((await measure('YMAX', 'empty', left, wordsEnd, right, smallWordmark.bottom)) > 180, 'the wordmark is there');
  assert.ok((await measure('YMAX', 'empty', 0, 0, width, wordsEnd - EDGE)) < 40, 'the last picture has no words');
  clean();
});
