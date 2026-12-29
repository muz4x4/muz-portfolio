import { expect, test } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, normalize } from 'node:path';

/** The app as it was before this change, built by the checks on GitHub. */
const BEFORE = process.env['BUILT_BEFORE'] ?? '';
const AFTER = 'dist';
const BASE = '/muz-portfolio/';
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const versionIn = (folder: string) => (JSON.parse(readFileSync(join(folder, 'version.json'), 'utf8')) as { version: string }).version;

/** Serves one build, then the other from the same address, as a release does. */
async function openSite() {
  let folder = BEFORE;
  const server = createServer((request, response) => {
    const path = normalize(new URL(request.url ?? '/', 'http://localhost').pathname.replace(BASE, '/'));
    const file = join(folder, path === '/' ? 'index.html' : path);
    if (!existsSync(file)) return void response.writeHead(404).end();
    response.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' }).end(readFileSync(file));
  });
  await new Promise<void>((resolve) => server.listen(0, 'localhost', resolve));
  return { address: `http://localhost:${(server.address() as AddressInfo).port}${BASE}`, release: () => (folder = AFTER), close: () => server.close() };
}

test('the released version updates to this one by itself, and its data is still there', async ({ page }) => {
  test.skip(BEFORE === '', 'BUILT_BEFORE says where the version before this one is.');
  test.skip(BEFORE !== '' && readFileSync(join(BEFORE, 'sw.js'), 'utf8') === readFileSync(join(AFTER, 'sw.js'), 'utf8'), 'Nothing in the app has changed.');
  test.setTimeout(60_000);
  await page.context().route((url) => url.hostname !== 'localhost', (route) => route.abort());
  const site = await openSite();
  try {
    await page.goto(site.address);
    await page.getByRole('button', { name: /Do it later/ }).click();
    await page.evaluate(() => { location.hash = '#/cash'; });
    await page.getByLabel('New cash balance, $').fill('1,234.56');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText('$1,234.56').first()).toBeVisible();
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    // Opening it again clears Undo, which an update would wait for.
    await page.evaluate(() => { location.hash = '#/settings'; });
    await page.reload();
    await expect(page.getByText(`Version ${versionIn(BEFORE)}`, { exact: true })).toBeVisible();

    site.release();
    await page.getByRole('button', { name: 'Check for a new version' }).click();
    // Nobody touches it now, so it switches after about 10 seconds.
    await expect(page.getByText(`Version ${versionIn(AFTER)}`, { exact: true })).toBeVisible({ timeout: 40_000 });
    await expect(page.getByRole('button', { name: 'Check for a new version' })).toBeVisible();
    await page.evaluate(() => { location.hash = '#/cash'; });
    await expect(page.getByText('$1,234.56').first()).toBeVisible();
  } finally {
    site.close();
  }
});
