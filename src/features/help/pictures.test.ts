import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import sizes from './pictures/sizes.json';

const FOLDER = new URL('.', import.meta.url);

it('uses every picture, and has each one it uses', () => {
  const files = readdirSync(new URL('pictures', FOLDER)).filter((file) => file.endsWith('.webp')).map((file) => file.replace('.webp', ''));
  expect(files.sort()).toEqual(Object.keys(sizes).sort());
  const words = readdirSync(FOLDER).filter((file) => file.endsWith('.tsx')).map((file) => readFileSync(new URL(file, FOLDER), 'utf8')).join('');
  for (const file of files) expect(words, file).toContain(`name="${file}"`);
});
