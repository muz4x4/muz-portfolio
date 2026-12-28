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
const BUILT_IN = ['workbox-core', 'workbox-precaching', 'workbox-routing'];
const TRADINGVIEW_NOTICE = 'TradingView Lightweight Charts™\nCopyright (с) 2025 TradingView, Inc. https://www.tradingview.com/';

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
    const notice = name === 'lightweight-charts' ? `${TRADINGVIEW_NOTICE}\n\n` : '';
    parts.push(`${details.name} ${details.version}\n\n${notice}${text}`);
  }
  parts.push(WORD_LIST_NOTICE);
  return `${parts.join(`\n\n${'-'.repeat(72)}\n\n`)}\n`;
}

function readPackage(folder: string): PackageFile {
  const path = join(folder, 'package.json');
  if (!existsSync(path)) throw new Error(`${folder} is not installed`);
  return JSON.parse(readFileSync(path, 'utf8')) as PackageFile;
}
