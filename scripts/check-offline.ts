/**
 * Fails if the built app wouldn't open offline. The service worker's list of files comes from a
 * library that can quietly find nothing, for example after an update to one it depends on.
 */
import { readdirSync, readFileSync } from 'node:fs';

const worker = readFileSync('dist/sw.js', 'utf8');
const needed = ['index.html', ...readdirSync('dist/assets').filter((name) => /\.(js|mjs|css|woff2|png|webp)$/.test(name)).map((name) => `assets/${name}`)];
const missing = needed.filter((name) => !worker.includes(`"${name}"`));

if (missing.length > 0) {
  console.error(`The app would not work offline. The service worker leaves out ${missing.length} of ${needed.length} files, such as ${missing[0]}.`);
  process.exit(1);
}
console.log(`The service worker holds all ${needed.length} files the app needs offline.`);
