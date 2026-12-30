import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';

export function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8'));
}

/** Written under another name first, so a run that is stopped halfway never leaves a broken file. */
export function saveJson(path: string, value: unknown): void {
  const unfinished = `${path}.tmp`;
  writeFileSync(unfinished, JSON.stringify(value, null, 2) + '\n');
  renameSync(unfinished, path);
}

export function fileExists(path: string): boolean {
  return existsSync(path);
}
