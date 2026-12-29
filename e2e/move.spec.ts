import { expect, test, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, normalize } from 'node:path';
import { NEW_ADDRESS, OLD_ADDRESS } from '../src/providers/addresses.ts';

const FOLDER = '/muz-portfolio/';
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const listen = (server: Server) => new Promise<string>((resolve) => server.listen(0, 'localhost', () => resolve(`http://localhost:${(server.address() as AddressInfo).port}`)));

/**
 * The same build at two addresses, as GitHub does it: in a folder of the old one, and at the top of the new one.
 * After `move`, the old one only sends the browser on. Both ports stand in for the real addresses inside the files.
 */
async function openSites() {
  let hasMoved = false;
  const real = { old: '', new: '' };
  const serve = (isOld: boolean) => createServer((request, response) => {
    const { pathname } = new URL(request.url ?? '/', 'http://localhost');
    const path = normalize(isOld ? pathname.replace(FOLDER, '/') : pathname);
    if (isOld && hasMoved) return void response.writeHead(301, { Location: `${real.new}${path}`, 'Access-Control-Allow-Origin': '*' }).end();
    const file = join('dist', path === '/' ? 'index.html' : path);
    if ((!isOld && !hasMoved) || !existsSync(file)) return void response.writeHead(404).end();
    response.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache', 'Access-Control-Allow-Origin': '*' });
    // By then the new address has a later version, which the old copy can never get.
    if (!isOld && path === '/version.json') return void response.end('{"version":"99.0.0"}');
    const isText = /\.(html|js|json)$/.test(file);
    response.end(isText ? readFileSync(file, 'utf8').replaceAll(NEW_ADDRESS, real.new).replaceAll(OLD_ADDRESS, real.old) : readFileSync(file));
  });
  const servers = [serve(true), serve(false)] as const;
  [real.old, real.new] = [await listen(servers[0]), await listen(servers[1])];
  return { old: `${real.old}${FOLDER}`, new: `${real.new}/`, move: () => { hasMoved = true; }, close: () => servers.forEach((server) => { server.closeAllConnections(); server.close(); }) };
}

/** Coming back to the app makes it look for a new version. */
async function look(page: Page): Promise<void> {
  const asked = page.waitForEvent('request', (request) => request.url().endsWith('version.json'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await asked;
  // Time for a wrong answer to show.
  await page.waitForTimeout(1_500);
}

test('an installed copy still opens with its data after the old address moves, and says where to go', async ({ page }) => {
  await page.context().route((url) => url.hostname !== 'localhost', (route) => route.abort());
  const site = await openSites();
  try {
    await page.goto(site.old);
    await page.getByRole('button', { name: /Do it later/ }).click();
    await page.evaluate(() => { location.hash = '#/cash'; });
    await page.getByLabel('New cash balance, $').fill('1,234.56');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText('$1,234.56').first()).toBeVisible();
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    const notice = page.getByRole('button', { name: 'The app has a new address' });

    await page.goto(`${site.old}#/home`);
    await page.reload();
    await expect(page.getByText('$1,234.56').first()).toBeVisible();
    await expect(notice).toHaveCount(0);

    site.move();
    // More than once, because looking for an update must not lose the copy that is kept.
    for (let time = 0; time < 3; time += 1) {
      await page.reload();
      await expect(notice).toBeVisible();
      expect(page.url()).toContain(site.old);
      await expect(page.getByText('$1,234.56').first()).toBeVisible();
      await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration())?.update().catch(() => undefined); });
    }
    // Looking for that version must not make it let go of its stored files, or the redirect would take over.
    await look(page);
    await page.reload();
    await look(page);
    await expect(page.getByText(/99\.0\.0/)).toHaveCount(0);
    expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()) !== undefined)).toBe(true);
    // Google sends the user back to the old address with its answer, which must not be passed on.
    await page.goto(`${site.old}#state=x&error=access_denied`);
    await page.reload();
    expect(page.url()).toContain(site.old);
    await notice.click();
    await page.getByRole('button', { name: 'Back up now' }).click();
    await expect(page.getByRole('heading', { name: 'Back up' })).toBeVisible();

    // The new address starts empty, works from the top of its address, and shows no notice.
    await page.goto(site.new);
    await expect(page.getByRole('heading', { name: 'Welcome to Muz Portfolio' })).toBeVisible();
    await page.getByRole('button', { name: /Do it later/ }).click();
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await expect(notice).toHaveCount(0);
  } finally {
    site.close();
  }
});

test('a new visitor to the old address is sent to the new one', async ({ page }) => {
  await page.context().route((url) => url.hostname !== 'localhost', (route) => route.abort());
  const site = await openSites();
  try {
    site.move();
    await page.goto(site.old);
    await expect(page.getByRole('heading', { name: 'Welcome to Muz Portfolio' })).toBeVisible();
    expect(page.url()).toContain(site.new);
  } finally {
    site.close();
  }
});
