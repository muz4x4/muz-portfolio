import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { WORD_LIST_NOTICE } from '../src/backup/passphraseWords.ts';

interface PackageFile {
  name: string;
  version: string;
  license?: string;
  dependencies?: Record<string, string>;
}

/** Bundled into the service worker by the build, so not listed under `dependencies`. */
const BUILT_IN = ['workbox-core', 'workbox-expiration', 'workbox-precaching', 'workbox-routing', 'workbox-strategies'];
/** What a library asks to have said besides its licence. */
const NOTICES: Partial<Record<string, string>> = {
  'lightweight-charts': 'TradingView Lightweight Charts™\nCopyright (с) 2025 TradingView, Inc. https://www.tradingview.com/',
  '@tesseract.js-data/eng': 'Trained data from the Tesseract project, under the Apache License 2.0. https://github.com/tesseract-ocr/tessdata_best',
};

/** Inside the PDF library's build for older browsers, which doesn't list it. */
const CORE_JS_NOTICE = `core-js (inside pdfjs-dist)

Copyright (c) 2013–2025 Denis Pushkarev (zloirock.ru), 2025–2026 CoreJS Company (core-js.io)

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`;

/** Collects the licence of everything inside the app that others made, as those licences require. */
export function collectLicences(root: string): string {
  const own = readPackage(root);
  const waiting = [...Object.keys(own.dependencies ?? {}), ...BUILT_IN];
  const seen = new Set<string>();
  const parts: string[] = [];
  for (let name = waiting.shift(); name !== undefined; name = waiting.shift()) {
    if (seen.has(name)) continue;
    seen.add(name);
    const folder = join(root, 'node_modules', name);
    const details = readPackage(folder);
    waiting.push(...Object.keys(details.dependencies ?? {}));
    const file = readdirSync(folder).find((entry) => /^licen[cs]e/i.test(entry));
    const text = file ? readFileSync(join(folder, file), 'utf8').trim() : `Licence: ${details.license ?? 'not stated'}`;
    const notice = NOTICES[name] ? `${NOTICES[name]}\n\n` : '';
    parts.push(`${details.name} ${details.version}\n\n${notice}${text}`);
  }
  parts.push(CORE_JS_NOTICE, WORD_LIST_NOTICE);
  return `${parts.join(`\n\n${'-'.repeat(72)}\n\n`)}\n`;
}

function readPackage(folder: string): PackageFile {
  const path = join(folder, 'package.json');
  if (!existsSync(path)) throw new Error(`${folder} is not installed`);
  return JSON.parse(readFileSync(path, 'utf8')) as PackageFile;
}
