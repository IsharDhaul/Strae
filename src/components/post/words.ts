import { clipRules } from './sizes';

/** 72 seconds reads "1:12". */
export function clock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

export type LengthProblem = 'too-long' | 'too-short';

export function lengthProblem(seconds: number): LengthProblem | null {
  if (seconds > clipRules.maxSeconds) return 'too-long';
  return seconds < clipRules.minSeconds ? 'too-short' : null;
}

const small = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const inWords = (count: number) => small[count] ?? String(count);

/** "Two are dimmed: one is longer than 90 seconds, one shorter than 5." Null when none are. */
export function dimmedNote(lengths: number[]): string | null {
  const problems = lengths.map(lengthProblem);
  const long = problems.filter((problem) => problem === 'too-long').length;
  const short = problems.filter((problem) => problem === 'too-short').length;
  const total = long + short;
  if (total === 0) return null;

  const count = inWords(total);
  const opening = `${count[0].toUpperCase()}${count.slice(1)} ${total === 1 ? 'is' : 'are'} dimmed:`;
  const { minSeconds, maxSeconds } = clipRules;
  if (short === 0) return `${opening} longer than ${maxSeconds} seconds.`;
  if (long === 0) return `${opening} shorter than ${minSeconds} seconds.`;
  return `${opening} ${inWords(long)} ${long === 1 ? 'is' : 'are'} longer than ${maxSeconds} seconds, ${inWords(short)} shorter than ${minSeconds}.`;
}
