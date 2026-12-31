/**
 * Fails if the built app wouldn't open offline, or could store a file of another version. The service worker's list of files comes from a
 * library that can quietly find nothing, for example after an update to one it depends on.
 */
import { readdirSync, readFileSync } from 'node:fs';

const worker = readFileSync('dist/sw.js', 'utf8');
const needed = ['index.html', 'start-help.js', ...readdirSync('dist/assets').filter((name) => /\.(js|mjs|css|woff2|png|webp)$/.test(name)).map((name) => `assets/${name}`)];
const missing = needed.filter((name) => !worker.includes(`"${name}"`));

if (missing.length > 0) {
  console.error(`The app would not work offline. The service worker leaves out ${missing.length} of ${needed.length} files, such as ${missing[0]}.`);
  process.exit(1);
}
const entries = worker.match(/\{[^{}]*\}/g) ?? [];
const unchecked = needed.filter((name) => !entries.some((entry) => entry.includes(`"${name}"`) && entry.includes('integrity:"sha384-')));
if (unchecked.length > 0) {
  console.error(`An update could store files of two versions, and then open blank. ${unchecked.length} have no checksum, such as ${unchecked[0]}.`);
  process.exit(1);
}
console.log(`The service worker holds all ${needed.length} files the app needs offline.`);
