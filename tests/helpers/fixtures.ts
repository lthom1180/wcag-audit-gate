import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDir = dirname(fileURLToPath(import.meta.url));
const fixturesDir = resolve(currentDir, '../fixtures');

export function loadHtmlFixture(filename: string): string {
  if (filename.trim().length === 0) {
    throw new Error('Fixture filename must be a non-empty string');
  }

  const fullPath = join(fixturesDir, filename);
  return readFileSync(fullPath, 'utf-8');
}