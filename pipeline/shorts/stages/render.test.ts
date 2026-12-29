import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { music, video } from '../config.ts';
import { ClipUnavailable } from '../lib/errors.ts';
import { loudnessOf, runFfmpeg, type RunFfmpeg } from '../lib/ffmpeg.ts';
import { readJson, saveJson } from '../lib/files.ts';
import { readTracks } from '../lib/music.ts';
import type { DrawVideo } from '../lib/remotion.ts';
import { runShort } from '../run.ts';
import { colors, shade, textArea, type VideoProps } from '../template/layout.ts';
import type { CutResult } from './cut.ts';
import { prepareMusic, renderStage, type RenderResult } from './render.ts';

const ID = 'tower-20261228';
const LOUDNESS = { input_i: '-20.50', input_tp: '-3.00', input_lra: '4.00', input_thresh: '-30.60', target_offset: '0.20' };

/** A short that is cut, with stand-ins for Remotion, FFmpeg and FFprobe. */
function setUp({ frames = '165', sound = true, withMusic = true, badMusic = false, loudness = LOUDNESS as object, texts = ['Stay a while', null] as (string | null)[], cityLabel = undefined as { text: string | null } | undefined } = {}) {
  const workFolder = mkdtempSync(join(tmpdir(), 'shorts-'));
  const folder = join(workFolder, ID);
  const musicFolder = join(workFolder, 'music');
  mkdirSync(join(folder, 'build'), { recursive: true });
  mkdirSync(musicFolder);
  if (withMusic) for (const { file } of readTracks()) writeFileSync(join(musicFolder, file), 'music');
  saveJson(join(folder, 'request.json'), { id: ID, format: 'quick', topic: 'Tower', city: 'New York', areaId: null });
  const clip = (id: string) => ({ source: 'pixabay', credit: { id, author: `Author ${id}`, url: `https://example.com/${id}` }, license: 'https://example.com/license' });
  saveJson(join(folder, 'script.json'), {});
  saveJson(join(folder, 'footage-check.json'), { shots: texts.map((screenText, i) => ({ screenText, clip: clip(String(i)) })), checks: [], cityLabel });
  const shots = ['build/seg-01.mp4', 'build/seg-02.mp4'];
  for (const file of shots) writeFileSync(join(folder, file), file);
  saveJson(join(folder, 'cut.json'), { shots: shots.map((file, i) => ({ clip: `pixabay-${i}`, file, frames: 50 + i * 5 })), endCardFrames: 60, totalSeconds: 5.5 });

  const drawn: { props: object; files: string[] }[] = [];
  const calls: string[][] = [];
  const setup = {
    workFolder,
    musicFolder,
    placesFolder: '',
    env: { SHORTS_MAX_USD_PER_SHORT: '0.50' },
    log: () => {},
    now: new Date(),
    fetch: (() => assert.fail('The render needs no internet')) as typeof fetch,
    drawVideo: (async ({ props, folder: served, file }) => {
      drawn.push({ props, files: readdirSync(served).sort() });
      writeFileSync(file, 'a video');
    }) as DrawVideo,
    runFfmpeg: (async (args) => {
      calls.push(args);
      if (args.at(-1) === '-') return `[Parsed_loudnorm_0]\n${JSON.stringify(loudness)}\n`;
      if (badMusic && args.includes('-stream_loop')) throw new ClipUnavailable('FFmpeg could not read this video');
      writeFileSync(args.at(-1)!, 'a file');
      return '';
    }) as RunFfmpeg,
    runFfprobe: async () =>
      JSON.stringify({
        streams: [
          { codec_type: 'video', width: 1080, height: 1920, avg_frame_rate: '30/1', nb_read_frames: frames },
          ...(sound ? [{ codec_type: 'audio' }] : []),
        ],
      }),
  };
  return {
    folder, drawn, calls,
    run: () => runShort(['--resume', ID], setup, [renderStage]),
    result: () => readJson<RenderResult>(join(folder, 'render.json')),
  };
}

test('the template gets each shot with its words, and every file it needs', async () => {
  const { run, drawn, folder, result } = setUp();
  await run();
  assert.deepEqual(drawn[0].props, {
    shots: [
      { file: 'shot-1.mp4', frames: 50, text: 'Stay a while' },
      { file: 'shot-2.mp4', frames: 55, text: null },
    ],
    endCardFrames: 60,
    cityLabel: null,
  });
  assert.deepEqual(drawn[0].files, ['newsreader-italic.ttf', 'newsreader.ttf', 'shot-1.mp4', 'shot-2.mp4']);
  assert.ok(existsSync(join(folder, `${ID}.mp4`)));
  assert.equal(result().frames, 165);
});

test('the saved city label is drawn, and what was drawn is on record', async () => {
  for (const cityLabel of [{ text: 'New York' }, { text: null }, undefined]) {
    const { run, drawn, result } = setUp({ cityLabel });
    await run();
    assert.equal((drawn[0].props as VideoProps).cityLabel, cityLabel?.text ?? null);
    assert.equal(result().cityLabel, cityLabel?.text ?? null);
  }
});

test('every clip and the music track are on record with their link and license', async () => {
  const { run, result } = setUp();
  await run();
  const { credits, track, shown } = result();
  assert.deepEqual(shown[0].clip, 'pixabay-0');
  assert.deepEqual(credits.footage.map(({ id, author, url, license }) => [id, author, url, license]), [
    ['0', 'Author 0', 'https://example.com/0', 'https://example.com/license'],
    ['1', 'Author 1', 'https://example.com/1', 'https://example.com/license'],
  ]);
  assert.equal(credits.music, `${track.title} by ${track.artist}`);
  assert.equal(credits.hasAiVoice, false);
});

test('a missing track, a wrong length and lost sound each stop the render', async () => {
  for (const [options, message] of [
    [{ withMusic: false }, /missing from shorts\/music\/. Download it from https:\/\/pixabay.com/],
    [{ badMusic: true }, /music file .* can't be played/],
    [{ frames: '164' }, /164 of 165 frames/],
    [{ sound: false }, /no sound/],
    [{ loudness: { ...LOUDNESS, input_i: '-inf' } }, /The music is silent/],
  ] as const) {
    const { run, folder } = setUp(options);
    await assert.rejects(run(), message);
    assert.equal(existsSync(join(folder, `${ID}.mp4`)), false);
    assert.equal(existsSync(join(folder, 'render.json')), false);
  }
});

test('a cut that was made from other clips is not drawn', async () => {
  const { run, folder, drawn } = setUp();
  const cut = readJson<CutResult>(join(folder, 'cut.json'));
  saveJson(join(folder, 'cut.json'), { ...cut, shots: cut.shots.map((shot) => ({ ...shot, clip: 'pixabay-other' })) });
  await assert.rejects(run(), /made from other clips/);
  assert.equal(drawn.length, 0);
});

test('the music has the mood of the script, and drawing the short again keeps it', async () => {
  const { run, folder, result } = setUp();
  saveJson(join(folder, 'script.json'), { mood: 'epic' });
  await run();
  const { track } = result();
  assert.equal(track.mood, 'epic');
  rmSync(join(folder, 'render.json'));
  await run();
  assert.equal(result().track.file, track.file);
});

test('a short with a style shows a clip twice, has no end card, and starts its music at the drop', async () => {
  const { run, folder, drawn, result, calls } = setUp();
  const { file } = readTracks().find(({ mood }) => mood === 'epic')!;
  const cut = readJson<CutResult>(join(folder, 'cut.json'));
  writeFileSync(join(folder, 'build/seg-03.mp4'), 'x');
  const pictures = [0, 1, 0].map((of, i) => ({ clip: `pixabay-${of}`, file: `build/seg-0${i + 1}.mp4`, frames: 55, of, text: i === 2 ? 'New York' : 'This is not Tokyo' }));
  const styledCut = { shots: pictures, endCardFrames: 0, totalSeconds: cut.totalSeconds, music: { file, start: 12.5, hasDrop: true } };
  saveJson(join(folder, 'cut.json'), styledCut);
  saveJson(join(folder, 'script.json'), { mood: 'epic', style: 'switch', notCity: 'Tokyo' });
  const checked = readJson<object>(join(folder, 'footage-check.json'));
  saveJson(join(folder, 'footage-check.json'), { ...checked, cityLabel: { text: 'New York' } });
  // The last short got another track, so this one is the turn of any of its mood: hold it to the one in the cut.
  saveJson(join(folder, '..', 'used-tracks.json'), [{ shortId: ID, file }]);
  await run();
  const props = drawn[0].props as VideoProps;
  assert.equal(props.isStyled, true);
  assert.equal(props.cityLabel, null);
  assert.deepEqual(props.shots.map(({ text }) => text), pictures.map(({ text }) => text));
  assert.equal(result().cityLabel, 'New York');
  assert.deepEqual(result().shown.map(({ clip }) => clip), ['pixabay-0', 'pixabay-1', 'pixabay-0']);
  // One credit for each clip, not for each picture.
  assert.equal(result().credits.footage.length, 2);
  assert.ok(calls.some((args) => args.some((arg) => arg.includes('atrim=start=12.500:duration=5.5'))));

  rmSync(join(folder, 'render.json'));
  saveJson(join(folder, 'cut.json'), { ...styledCut, music: { ...styledCut.music, file: 'other.mp3' } });
  await assert.rejects(run(), /follow another track/);
});

test('words stay on the screen of a tall phone, and off what the app draws', () => {
  // The app fills the screen, so a phone of 393 by 852 points cuts off the sides.
  const scale = video.height / 852;
  const cutOff = (video.width - 393 * scale) / 2;
  const margin = 20 * scale;
  assert.ok(textArea.left >= cutOff + margin && textArea.right <= video.width - cutOff - margin);
  // Tabs end about 107 points down. The buttons start about 345 above the bottom.
  assert.ok(textArea.top >= 107 * scale);
  assert.ok(textArea.bottom <= video.height - 345 * scale);
});

test('the shade behind words is dark enough to read them on a white clip', () => {
  const light = (value: number) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  const luminance = (rgb: number[]) => rgb.map(light).reduce((sum, value, i) => sum + value * [0.2126, 0.7152, 0.0722][i], 0);
  const ink = [1, 3, 5].map((at) => parseInt(colors.ink.slice(at, at + 2), 16) / 255);
  const behind = Array(3).fill(1 - shade);
  assert.ok((luminance(ink) + 0.05) / (luminance(behind) + 0.05) >= 4.5);
});

const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0;
test('quiet and loud music both come out at the same loudness, and as long as the video', { skip: hasFfmpeg ? false : 'FFmpeg is not installed here' }, async () => {
  await Promise.all(
    [
      ['0.02', '12'],
      ['0.9', '12'],
      // Shorter than the video, so it starts again.
      ['0.5', '4'],
    ].map(async ([volume, length]) => {
      const folder = mkdtempSync(join(tmpdir(), 'music-'));
      const [track, out] = ['track.wav', 'music.wav'].map((name) => join(folder, name));
      await runFfmpeg(['-f', 'lavfi', '-i', `sine=frequency=440:duration=${length},volume=${volume}`, track]);
      await prepareMusic(runFfmpeg, track, 9, out);
      const { loudness, peak } = await loudnessOf(runFfmpeg, out);
      assert.ok(Math.abs(loudness - music.loudness) <= 1, `${loudness} LUFS`);
      assert.ok(peak <= 0, `${peak} dB`);
      const said = await runFfmpeg(['-v', 'info', '-i', out, '-f', 'null', '-']);
      assert.match(said, /Duration: 00:00:09\.00/);
    }),
  );
});
