// Finds the hits in a piece of music, such as drum beats, and the moment where it gets louder at
// once, which people call the drop. Then moves cuts onto them. Soft music has few clear hits, and
// there the cuts stay where the style wants them.

import { readFileSync, rmSync } from 'node:fs';

import { beats } from '../config.ts';
import type { RunFfmpeg } from './ffmpeg.ts';

/** Seconds into the track. A stronger hit is easier to hear. */
export type Hit = { time: number; strength: number };
/** `levels` holds how loud each step of the track is, in decibels. */
export type Sound = { hits: Hit[]; levels: number[]; stepSeconds: number; seconds: number };
/** `start` is where in the track the video begins. `cuts` are the moments a new picture comes, in seconds of the video. */
export type CutTimes = { start: number; cuts: number[]; hasDrop: boolean };

/** Reads the start of a track. `file` is a scratch file, gone afterwards. */
export async function listenTo(run: RunFfmpeg, track: string, file: string): Promise<Sound> {
  await run(['-i', track, '-map', '0:a:0', '-t', String(beats.listenSeconds), '-ac', '1', '-ar', String(beats.rate), '-f', 's16le', file]);
  const bytes = readFileSync(file);
  rmSync(file);
  const samples = new Float32Array(Math.floor(bytes.length / 2));
  for (let i = 0; i < samples.length; i += 1) samples[i] = bytes.readInt16LE(i * 2) / 32768;
  return soundIn(samples);
}

export function soundIn(samples: Float32Array): Sound {
  const step = Math.round(beats.rate * beats.stepSeconds);
  const stepSeconds = step / beats.rate;
  const count = Math.floor(samples.length / step);
  const levels = Array.from({ length: count }, (_, i) => decibels(samples.subarray(i * step, (i + 1) * step).reduce((sum, one) => sum + one ** 2, 0) / step));

  // A hit adds sound at many pitches at once. A long note or a voice adds it at few.
  const pitches: Float32Array[] = [];
  for (let from = 0; from + WINDOW <= samples.length; from += step) pitches.push(pitchesIn(samples, from));
  const added = pitches.map((now, i) => (i < 2 ? 0 : now.reduce((sum, one, pitch) => sum + Math.max(0, one - pitches[i - 2][pitch]), 0)));
  const mean = (all: number[]) => all.reduce((sum, one) => sum + one, 0) / all.length;
  const around = (all: number[], i: number, seconds: number) => {
    const reach = Math.round(seconds / stepSeconds);
    return all.slice(Math.max(0, i - reach), i + reach + 1);
  };
  const strengths = added.map((one, i) => Math.max(0, one - mean(around(added, i, beats.usualSeconds))));
  const hits = strengths.flatMap((strength, i) => {
    const isHighest = strength === Math.max(...around(strengths, i, beats.apartSeconds));
    return strength >= beats.minStrength && isHighest ? [{ time: i * stepSeconds + WINDOW / 2 / beats.rate, strength }] : [];
  });
  return { hits, levels, stepSeconds, seconds: count * stepSeconds };
}

/** Samples looked at together. A power of two, for the sum below. */
const WINDOW = 512;
const WAVES = Array.from({ length: WINDOW / 2 }, (_, i) => [Math.cos((2 * Math.PI * i) / WINDOW), -Math.sin((2 * Math.PI * i) / WINDOW)]);

/** How loud each pitch is at one moment: a fast Fourier transform, on a scale closer to hearing. */
function pitchesIn(samples: Float32Array, from: number): Float32Array {
  const real = new Float32Array(WINDOW);
  const imaginary = new Float32Array(WINDOW);
  for (let i = 0; i < WINDOW; i += 1) {
    let turned = 0;
    for (let bit = 1, rest = i; bit < WINDOW; bit <<= 1, rest >>= 1) turned = (turned << 1) | (rest & 1);
    real[turned] = samples[from + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / WINDOW));
  }
  for (let size = 2; size <= WINDOW; size <<= 1) {
    for (let i = 0; i < WINDOW; i += size) {
      for (let k = 0; k < size / 2; k += 1) {
        const [cos, sin] = WAVES[(k * WINDOW) / size];
        const [low, high] = [i + k, i + k + size / 2];
        const r = real[high] * cos - imaginary[high] * sin;
        const m = real[high] * sin + imaginary[high] * cos;
        real[high] = real[low] - r;
        imaginary[high] = imaginary[low] - m;
        real[low] += r;
        imaginary[low] += m;
      }
    }
  }
  return Float32Array.from({ length: WINDOW / 2 }, (_, i) => Math.log(1 + (400 * Math.hypot(real[i], imaginary[i])) / WINDOW));
}

/** Silence is as quiet as we count. */
function decibels(power: number): number {
  return Math.max(-60, 10 * Math.log10(power + 1e-9));
}

/**
 * The strongest hit where the music gets louder and stays so, with `before` seconds of track ahead of
 * it and `after` behind. Null if nothing stands out.
 */
export function findDrop({ hits, levels, stepSeconds, seconds }: Sound, before: number, after: number): number | null {
  const mean = (from: number, to: number) => {
    const part = levels.slice(Math.round(from / stepSeconds), Math.round(to / stepSeconds));
    return decibels(part.reduce((sum, level) => sum + 10 ** (level / 10), 0) / part.length);
  };
  const { dropWindow } = beats;
  const rises = hits
    .filter(({ time }) => time >= Math.max(before, dropWindow) && time + Math.max(after, dropWindow) <= seconds)
    .map((hit) => ({ ...hit, rise: mean(hit.time, hit.time + dropWindow) - mean(hit.time - dropWindow, hit.time) }))
    .filter(({ rise }) => rise >= beats.minRise);
  // Decibels of rise count most. Among moments with about the same rise, the strongest hit is the one people hear.
  const top = Math.max(...rises.map(({ rise }) => rise));
  return rises.filter(({ rise }) => rise >= top - 1.5).sort((a, b) => b.strength - a.strength)[0]?.time ?? null;
}

/**
 * Moves each wanted cut to the best hit near it. `drop` is the cut that has to land on the music's
 * drop, or null. The last cut may move, but the end of the video never does.
 */
export function cutTimes(wanted: number[], total: number, drop: number | null, sound: Sound): CutTimes {
  const dropTime = drop === null ? null : findDrop(sound, wanted[drop], total - wanted[drop]);
  const start = dropTime === null ? 0 : dropTime - wanted[drop!];
  const cuts: number[] = [];
  for (const [i, want] of wanted.entries()) {
    if (dropTime !== null && i === drop) {
      cuts.push(want);
      continue;
    }
    const earliest = (cuts.at(-1) ?? 0) + beats.shortestShot;
    // The drop doesn't move, so the cut before it keeps its distance.
    const latest = (dropTime !== null && i < drop! ? wanted[drop!] - (drop! - i) * beats.shortestShot : total - (wanted.length - i) * beats.shortestShot);
    const gap = Math.min(want - (wanted[i - 1] ?? 0), (wanted[i + 1] ?? total) - want);
    const reach = Math.min(beats.reach, gap * 0.45);
    const near = sound.hits
      .map(({ time, strength }) => ({ at: time - start, strength }))
      .filter(({ at }) => Math.abs(at - want) <= reach && at >= earliest && at <= latest)
      // A strong hit a little further away beats a weak one close by.
      .sort((a, b) => b.strength * (1 - Math.abs(b.at - want) / (2 * reach)) - a.strength * (1 - Math.abs(a.at - want) / (2 * reach)));
    cuts.push(near[0]?.at ?? Math.min(Math.max(want, earliest), latest));
  }
  return { start, cuts, hasDrop: dropTime !== null };
}
