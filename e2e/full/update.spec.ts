import { expect, test, type Page } from '@playwright/test';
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

const askForGoneScript = (page: string) => page.replace(/assets\/index-[^"]+\.js/, 'assets/index-gone.js');

/** Serves one build, then the other from the same address, as a release does. The same build twice only looks new. */
async function openSite(before: string) {
  let folder = before;
  let isReleased = false;
  let onlyNumber: string | null = null;
  let isSavingStuck = false;
  let isPageOld = false;
  let hasNewPage = false;
  let oldPagesGiven = 0;
  const server = createServer((request, response) => {
    const path = normalize(new URL(request.url ?? '/', 'http://localhost').pathname.replace(BASE, '/'));
    if (onlyNumber && path.endsWith('version.json')) return void response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ version: onlyNumber }));
    const file = join(folder, path === '/' ? 'index.html' : path);
    if (!existsSync(file)) return void response.writeHead(404).end();
    // Just after a release GitHub can still hand out the page of the version before, whose script is gone.
    if (isPageOld && /^\/(index\.html)?$/.test(path)) oldPagesGiven += 1;
    if (isPageOld && /^\/(index\.html)?$/.test(path)) return void response.writeHead(200, { 'Content-Type': 'text/html', 'Cache-Control': 'no-cache' }).end(askForGoneScript(readFileSync(file, 'utf8')));
    if (isSavingStuck && path.endsWith('sw.js')) return void response.writeHead(200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-cache' }).end(`${readFileSync(file, 'utf8')}\nCacheStorage.prototype.match = () => new Promise(() => undefined);`);
    // The real limit is too long to sit through.
    if (path.endsWith('worker-fetch.js')) return void response.writeHead(200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-cache' }).end(readFileSync(file, 'utf8').replace('GIVE_UP_AFTER = 90_000', 'GIVE_UP_AFTER = 3_000'));
    // The worker fetches a page again only if its revision is new.
    if (hasNewPage && path.endsWith('sw.js')) return void response.writeHead(200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-cache' }).end(readFileSync(file, 'utf8').replace(/("?url"?:"index\.html","?revision"?:")\w+/, '$1new').replace(/("?revision"?:")\w+(","?url"?:"index\.html")/, '$1new$2'));
    response.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
    response.end(isReleased && path.endsWith('sw.js') ? `${readFileSync(file, 'utf8')}\n// Released` : readFileSync(file));
  });
  await new Promise<void>((resolve) => server.listen(0, 'localhost', resolve));
  return { address: `http://localhost:${(server.address() as AddressInfo).port}${BASE}`, release: () => { folder = AFTER; isReleased = true; isSavingStuck = false; }, releaseStuck: () => { isSavingStuck = true; }, releaseWithOldPage: () => { folder = AFTER; hasNewPage = true; isPageOld = true; }, oldPagesGiven: () => oldPagesGiven, pageArrives: () => { isPageOld = false; }, publishNumberOnly: (version: string) => { onlyNumber = version; }, close: () => server.close() };
}

/** The app looks for a new version as it opens. This waits for that, so that a release after it is found by the tap alone. */
async function reopenAndLook(page: Page): Promise<void> {
  const looked = page.waitForResponse((response) => response.url().endsWith('version.json'));
  await page.reload();
  await (await looked).finished();
  await page.waitForTimeout(500);
}

test('the released version updates to this one by itself, and its data is still there', async ({ page }) => {
  test.skip(BEFORE === '', 'BUILT_BEFORE says where the version before this one is.');
  test.skip(BEFORE !== '' && readFileSync(join(BEFORE, 'sw.js'), 'utf8') === readFileSync(join(AFTER, 'sw.js'), 'utf8'), 'Nothing in the app has changed.');
  test.setTimeout(60_000);
  await page.context().route((url) => url.hostname !== 'localhost', (route) => route.abort());
  const site = await openSite(BEFORE);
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

test('an update that never takes over is tried again by opening the app afresh', async ({ page }) => {
  await page.context().route((url) => url.hostname !== 'localhost', (route) => route.abort());
  // Until the page opens again, the new version hears nothing, as on an iPhone that has been asleep.
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('muz-portfolio:reopened-at')) ServiceWorker.prototype.postMessage = () => undefined;
  });
  const site = await openSite(AFTER);
  try {
    await page.goto(site.address);
    await page.getByRole('button', { name: /Do it later/ }).click();
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await page.evaluate(() => { location.hash = '#/settings'; });
    await reopenAndLook(page);
    site.release();
    await page.getByRole('button', { name: 'Check for a new version' }).click();
    await page.getByRole('button', { name: 'Switch now' }).click();
    await expect(page.getByRole('button', { name: 'Switching…' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Check for a new version' })).toBeVisible({ timeout: 15_000 });
    expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.waiting ?? null)).toBeNull();
  } finally {
    site.close();
  }
});

test('a download that stalls while saving is dropped, so the next version can arrive', async ({ page }) => {
  test.setTimeout(60_000);
  await page.context().route((url) => url.hostname !== 'localhost', (route) => route.abort());
  const site = await openSite(AFTER);
  try {
    await page.goto(site.address);
    await page.getByRole('button', { name: /Do it later/ }).click();
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await page.evaluate(() => { location.hash = '#/settings'; });
    await page.reload();
    site.releaseStuck();
    await page.getByRole('button', { name: 'Check for a new version' }).click();
    await expect(page.getByText(/Getting a new version/)).toBeVisible();
    // A newer version comes out while the older one is still stuck.
    site.release();
    const opened = page.waitForEvent('load', { timeout: 40_000 });
    await opened;
    await expect(page.getByRole('button', { name: 'Check for a new version' })).toBeVisible();
    const held = await page.evaluate(async () => { const found = await navigator.serviceWorker.getRegistration(); return [found?.installing ?? null, found?.waiting ?? null]; });
    expect(held).toEqual([null, null]);
  } finally {
    site.close();
  }
});

test('a version that arrived without the page noticing is switched to through the worker in use', async ({ page }) => {
  await page.context().route((url) => url.hostname !== 'localhost', (route) => route.abort());
  // The page goes on seeing a download, as an iPhone did.
  await page.addInitScript(() => {
    if (sessionStorage.getItem('muz-portfolio:reopened-at')) return;
    const worker = Object.assign(new EventTarget(), { state: 'installing' });
    const read = Object.getOwnPropertyDescriptor(ServiceWorkerRegistration.prototype, 'waiting')?.get;
    Object.defineProperty(ServiceWorkerRegistration.prototype, 'installing', { get(this: ServiceWorkerRegistration) { return read?.call(this) ? worker : null; } });
    Object.defineProperty(ServiceWorkerRegistration.prototype, 'waiting', { get: () => null });
  });
  const site = await openSite(AFTER);
  try {
    await page.goto(site.address);
    await page.getByRole('button', { name: /Do it later/ }).click();
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await page.evaluate(() => { location.hash = '#/settings'; });
    await page.reload();
    site.release();
    await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration())?.update(); });
    await page.waitForTimeout(1_000);
    const opened = page.waitForEvent('load', { timeout: 20_000 });
    await page.getByRole('button', { name: 'Check for a new version' }).click();
    await opened;
    await expect(page.getByRole('button', { name: 'Check for a new version' })).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem('muz-portfolio:reopened-at'))).toBeNull();
  } finally {
    site.close();
  }
});

test('a new version takes over although Google wants the user to sign in again', async ({ page }) => {
  await page.context().route((url) => url.hostname !== 'localhost', (route) => route.abort());
  const site = await openSite(AFTER);
  try {
    await page.goto(site.address);
    await page.getByRole('button', { name: /Do it later/ }).click();
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await page.evaluate(() => new Promise<void>((resolve, reject) => {
      const opening = indexedDB.open('muz-portfolio');
      opening.onsuccess = () => {
        const saving = opening.result.transaction('settings', 'readwrite');
        saving.objectStore('settings').put({ token: '', expiresAt: 1, email: 'demo-account', mustAsk: true, renewedAt: 1 }, 'googleSession');
        saving.objectStore('settings').put('done', 'setupStep');
        saving.objectStore('settings').put({ deviceId: 'demo-device', hasJoined: true, sent: null, merged: {}, lastSyncedAt: 1 }, 'drive');
        saving.oncomplete = () => { opening.result.close(); resolve(); };
        saving.onerror = () => reject(new Error('Not saved'));
      };
    }));
    await page.reload();
    const reminder = page.getByRole('alertdialog', { name: 'Sign in to Google again' });
    await expect(reminder).toBeVisible();
    site.release();
    const opened = page.waitForEvent('load', { timeout: 20_000 });
    await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration())?.update(); });
    await opened;
    await expect(reminder).toBeVisible();
    await page.getByRole('button', { name: /Not now/ }).click();
    await expect(reminder).toBeHidden();
    await page.reload();
    await expect(page.getByText('Sign in', { exact: true })).toBeVisible();
    await expect(reminder).toBeHidden();
    expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.waiting ?? null)).toBeNull();
  } finally {
    site.close();
  }
});

test('a new version that the browser never brings is loaded from the start, and saved data stays', async ({ page }) => {
  test.setTimeout(60_000);
  await page.context().route((url) => url.hostname !== 'localhost', (route) => route.abort());
  const site = await openSite(AFTER);
  const isHeld = () => page.evaluate(() => navigator.serviceWorker.controller !== null);
  const update = async () => {
    await page.getByRole('button', { name: 'Check for a new version' }).click();
    await expect(page.getByText(/Version 99\.0\.0 is ready/)).toBeVisible({ timeout: 15_000 });
    const opened = page.waitForEvent('load');
    await page.getByRole('button', { name: 'Switch now' }).click();
    await opened;
  };
  try {
    await page.goto(site.address);
    await page.getByRole('button', { name: /Do it later/ }).click();
    await page.evaluate(() => { location.hash = '#/cash'; });
    await page.getByLabel('New cash balance, $').fill('1,234.56');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText('$1,234.56').first()).toBeVisible();
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await page.evaluate(() => { location.hash = '#/settings'; });
    await reopenAndLook(page);
    expect(await isHeld()).toBe(true);

    site.publishNumberOnly('99.0.0');
    await update();
    expect(await isHeld()).toBe(true);
    // Just after a release that is normal, so it says nothing by itself for 10 minutes.
    await page.waitForTimeout(3_000);
    await expect(page.getByText(/Version 99\.0\.0 is ready/)).toHaveCount(0);
    // Opening it again changed nothing, so this time it lets go of the version it holds.
    await update();
    expect(await isHeld()).toBe(false);
    await page.evaluate(() => { location.hash = '#/cash'; });
    await expect(page.getByText('$1,234.56').first()).toBeVisible();
  } finally {
    site.close();
  }
});

test('a new version takes over while Set up Insights is left open beside Home', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 1024 });
  await page.context().route((url) => url.hostname !== 'localhost', (route) => route.abort());
  const site = await openSite(AFTER);
  try {
    await page.goto(site.address);
    await page.getByRole('button', { name: /Do it later/ }).click();
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await page.evaluate(() => { location.hash = '#/insights-setup'; });
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Set up Insights' })).toBeVisible();
    site.release();
    const opened = page.waitForEvent('load', { timeout: 25_000 });
    await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration())?.update(); });
    await opened;
    await expect(page.getByRole('heading', { name: 'Set up Insights' })).toBeVisible();
    expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.waiting ?? null)).toBeNull();
  } finally {
    site.close();
  }
});

test('a new version takes over while Cash and shares is left open with an amount on its slider', async ({ page }) => {
  await page.context().route((url) => url.hostname !== 'localhost', (route) => route.abort());
  const site = await openSite(AFTER);
  try {
    await page.goto(site.address);
    await page.getByRole('button', { name: /Do it later/ }).click();
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await page.evaluate(() => { location.hash = '#/cash'; });
    await page.getByLabel('New cash balance, $').fill('5,000');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText('$5,000.00').first()).toBeVisible();
    await page.evaluate(() => { location.hash = '#/cash-and-shares'; });
    // Opened again, so that nothing is left to undo.
    await page.reload();
    const slider = page.getByRole('slider');
    await slider.fill('900');
    await expect(slider).toHaveAttribute('aria-valuetext', /^Buy \$/);
    const chosen = (await slider.getAttribute('aria-valuetext')) ?? '';
    site.release();
    const opened = page.waitForEvent('load', { timeout: 25_000 });
    await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration())?.update(); });
    await opened;
    await expect(slider).toHaveAttribute('aria-valuetext', chosen);
  } finally {
    site.close();
  }
});

test('says that a trade being entered is holding up an update, once the user has paused', async ({ page }) => {
  await page.context().route((url) => url.hostname !== 'localhost', (route) => route.abort());
  const site = await openSite(AFTER);
  try {
    await page.goto(site.address);
    await page.getByRole('button', { name: /Do it later/ }).click();
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await page.evaluate(() => { location.hash = '#/trade'; });
    await page.reload();
    site.release();
    await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration())?.update(); });
    const popUp = page.getByRole('alertdialog', { name: 'New version waiting' });
    await expect(popUp).toContainText('Save this trade, or leave the screen', { timeout: 20_000 });
    await popUp.getByRole('button', { name: 'Go back to it' }).click();
    await expect(popUp).toBeHidden();
    // Leaving the screen is enough for it to update by itself.
    const opened = page.waitForEvent('load', { timeout: 25_000 });
    await page.evaluate(() => { location.hash = '#/home'; });
    await opened;
  } finally {
    site.close();
  }
});

test('a release that arrives with the page of another version is refused, and comes once it is whole', async ({ page }) => {
  test.setTimeout(60_000);
  await page.context().route((url) => url.hostname !== 'localhost', (route) => route.abort());
  const site = await openSite(AFTER);
  const held = () => page.evaluate(async () => { const found = await navigator.serviceWorker.getRegistration(); return [found?.installing ?? null, found?.waiting ?? null]; });
  try {
    await page.goto(site.address);
    await page.getByRole('button', { name: /Do it later/ }).click();
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await page.evaluate(() => { location.hash = '#/settings'; });
    await page.reload();
    site.releaseWithOldPage();
    await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration())?.update(); });
    await expect.poll(held, { timeout: 20_000 }).toEqual([null, null]);
    expect(site.oldPagesGiven()).toBeGreaterThan(0);
    // The app's own look has to be over and refused too, or the whole release could arrive in the middle of it.
    await reopenAndLook(page);
    await expect(page.getByRole('button', { name: 'Check for a new version' })).toBeVisible();
    await expect.poll(held, { timeout: 20_000 }).toEqual([null, null]);
    site.pageArrives();
    const opened = page.waitForEvent('load', { timeout: 30_000 });
    await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration())?.update(); });
    await opened;
    await expect(page.getByRole('button', { name: 'Check for a new version' })).toBeVisible();
  } finally {
    site.close();
  }
});

test('a stored page whose script is gone repairs itself, and saved data stays', async ({ page }) => {
  await page.context().route((url) => url.hostname !== 'localhost', (route) => route.abort());
  const site = await openSite(AFTER);
  try {
    await page.goto(site.address);
    await page.getByRole('button', { name: /Do it later/ }).click();
    await page.evaluate(() => { location.hash = '#/cash'; });
    await page.getByLabel('New cash balance, $').fill('1,234.56');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText('$1,234.56').first()).toBeVisible();
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await page.evaluate(async () => {
      for (const name of await caches.keys()) {
        const cache = await caches.open(name);
        for (const request of await cache.keys()) {
          if (!new URL(request.url).pathname.endsWith('/index.html')) continue;
          const words = (await (await cache.match(request))?.text())?.replace(/assets\/index-[^"]+\.js/, 'assets/index-gone.js');
          await cache.put(request, new Response(words, { headers: { 'Content-Type': 'text/html' } }));
        }
      }
    });
    await page.reload();
    await expect(page.getByText('$1,234.56').first()).toBeVisible({ timeout: 20_000 });
  } finally {
    site.close();
  }
});
