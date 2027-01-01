import { expect, test as base, type Locator, type Page } from '@playwright/test';

/** Fails on any error in the page, and keeps every test off the network. */
const test = base.extend<{ app: Page }>({
  app: async ({ page, context }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await context.route((url) => url.hostname !== 'localhost', (route) => route.abort());
    // Without a share sheet the app downloads a backup, which a test can catch.
    await page.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'canShare', { value: undefined }); });
    await page.goto('./');
    await use(page);
    expect(errors).toEqual([]);
  },
});

const PASSPHRASE = 'made up words for tests';

async function show(app: Page, screen: string): Promise<void> {
  await app.evaluate((hash) => { location.hash = hash; }, `#/${screen}`);
}

/**
 * Reloads, then waits for the app's own look for a new version to end. Reloading again in the middle of one makes WebKit
 * report the cut-off request for sw.js as an error in the page, though the app handles it.
 */
async function reloadAndSettle(app: Page): Promise<void> {
  const looking = app.waitForRequest(/version\.json/);
  await app.reload();
  await looking;
  // The browser does these in turn, so this one ends after the app's. WebKit has been seen never to answer, so it isn't waited for long.
  await app.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    await Promise.race([registration?.update().catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 3_000))]);
  });
}

async function enterCash(app: Page, amount: string): Promise<void> {
  await show(app, 'cash');
  await app.getByLabel('New cash balance, $').fill(amount);
  await app.getByRole('button', { name: 'Save', exact: true }).click();
}

test('the demo opens, draws a chart and fits the screen', async ({ app }) => {
  await app.getByRole('button', { name: /Try the demo/ }).click();
  for (const screen of ['home', 'trade', 'cash', 'cash-and-shares', 'money', 'graph/value', 'graph/assets', 'graph/total', 'asset/demo-asset-1', 'assets', 'add-asset', 'settings', 'help', 'stock/stock:DEMO1', 'analyse/stock:DEMO1', 'ticker/crypto:BTC']) {
    await show(app, screen);
    await expect(app.locator('main:visible').last()).toBeVisible();
    const overflow = await app.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${screen} is wider than the display`).toBeLessThanOrEqual(0);
  }
  await expect(app.locator('canvas').first()).toBeVisible();
});

test('pointing at a stock’s graph gives the change from its start, and no volume', async ({ app }) => {
  await app.getByRole('button', { name: /Try the demo/ }).click();
  await show(app, 'stock/stock:DEMO1');
  await app.getByRole('button', { name: '1Y', exact: true }).click();
  await app.getByRole('button', { name: 'Show or hide' }).click();
  await app.getByRole('button', { name: 'Volume', exact: true }).click();
  const chart = app.getByRole('img', { name: /^Price chart of/ });
  await expect(chart.locator('canvas').first()).toBeVisible();
  // At the top, clear of the bar at the bottom of a short display.
  await chart.hover({ position: { x: 120, y: 40 } });
  await expect(chart).toContainText(/, US\$[\d.,]+, [+−]?[\d.,]+% from start/);
  await expect(chart).not.toContainText('traded');
});

test('dragging the slider plans trades at once, and dragging it back clears them', async ({ app, browserName }) => {
  await app.getByRole('button', { name: /Try the demo/ }).click();
  await show(app, 'cash-and-shares');
  const slider = app.getByRole('slider');
  await expect(slider).toBeVisible();
  await expect(app.getByText('By your cash rules')).toBeVisible();
  // On a phone held sideways the slider starts below the fold, where the mouse can't reach it.
  await slider.evaluate((input) => { input.scrollIntoView({ block: 'center' }); });
  const box = await slider.boundingBox();
  if (!box) throw new Error('The slider has no size');
  const middle = box.y + box.height / 2;
  await app.mouse.move(box.x + box.width / 2, middle);
  await app.mouse.down();
  await app.mouse.move(box.x + box.width * 0.3, middle, { steps: 8 });
  await expect(slider).toHaveAttribute('aria-valuetext', /^Sell \$/);
  await expect(app.getByText('Shares to sell')).toBeVisible();
  await app.mouse.move(box.x + box.width * 0.9, middle, { steps: 8 });
  await expect(app.getByText('Shares to buy')).toBeVisible();
  await app.mouse.move(box.x + box.width / 2, middle, { steps: 8 });
  await app.mouse.up();
  await expect(slider).toHaveAttribute('aria-valuetext', 'Nothing');
  // Chromium alone can be slowed down to an old phone's speed.
  if (browserName !== 'chromium') return;
  const devtools = await app.context().newCDPSession(app);
  await devtools.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  const middling = await slider.evaluate(async (input: HTMLInputElement) => {
    const times: number[] = [];
    for (let position = -2000; position <= 2000; position += 50) {
      const start = performance.now();
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, String(position));
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((resolve) => { requestAnimationFrame(() => { setTimeout(resolve); }); });
      times.push(performance.now() - start);
    }
    return times.sort((a, b) => a - b)[times.length >> 1] ?? Infinity;
  });
  // Drawn and all. It is far quicker than this, but a shared computer can be slow.
  expect(middling).toBeLessThan(150);
});

test('the Portfolio box stays the same height on every range', async ({ app }) => {
  await app.getByRole('button', { name: /Try the demo/ }).click();
  await show(app, 'home');
  const box = app.locator('section', { has: app.getByRole('heading', { name: 'Portfolio', exact: true }) });
  const ranges = app.getByRole('group', { name: 'Time range' }).first();
  for (const width of [320, 390]) {
    await app.setViewportSize({ width, height: 844 });
    const heights = new Set<number>();
    for (const range of ['1D', '5D', '1M', '6M', 'YTD', '1Y', '5Y', 'ALL']) {
      await ranges.getByRole('button', { name: range, exact: true }).click();
      await expect(ranges.getByRole('button', { name: range, exact: true })).toHaveAttribute('aria-pressed', 'true');
      heights.add(await box.evaluate((element) => Math.round(element.getBoundingClientRect().height)));
    }
    expect([...heights], `heights at ${width} wide`).toHaveLength(1);
  }
});

test('the last button on a screen scrolls clear of the edge', async ({ app }) => {
  await app.getByRole('button', { name: /Try the demo/ }).click();
  await show(app, 'stock/stock:DEMO1');
  const last = app.getByRole('main').last().getByRole('button', { name: 'My buys, sells and dividends' });
  await expect(last).toBeVisible();
  await app.locator('main:visible').last().evaluate((screen) => { screen.scrollTo(0, screen.scrollHeight); });
  const button = await last.boundingBox();
  if (!button) throw new Error('The button is missing.');
  expect(await app.evaluate(() => innerHeight) - (button.y + button.height)).toBeGreaterThanOrEqual(14);
});

test('the top edge has what iOS needs to leave out its blur, and nobody sees or feels it', async ({ app }) => {
  const edge = app.locator('.top-edge');
  await expect(edge).toBeHidden();
  // No engine here can pretend to be on the Home Screen, so the rules for it are made to count everywhere.
  const found = await app.evaluate(() => [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules])
    .filter((rule) => rule instanceof CSSMediaRule && rule.media.mediaText.includes('standalone'))
    .map((rule) => { (rule as CSSMediaRule).media.mediaText = 'all'; }).length);
  expect(found).toBeGreaterThan(0);
  await expect(edge).toBeVisible();
  const size = app.viewportSize();
  expect(await edge.boundingBox()).toEqual({ x: 0, y: 0, width: size?.width, height: 12 });
  await expect(edge).toHaveCSS('position', 'fixed');
  await expect(edge).toHaveCSS('background-color', 'rgb(21, 22, 28)');
  await expect(edge).toHaveCSS('background-clip', 'text');
  // The app still fills the screen, and no more.
  expect(await app.evaluate(() => document.getElementById('root')?.getBoundingClientRect().height)).toBe(size?.height);
  expect(await edge.evaluate((part) => {
    const under = document.elementFromPoint(innerWidth / 2, 4);
    part.style.pointerEvents = 'auto';
    const top = document.elementFromPoint(innerWidth / 2, 4);
    part.style.pointerEvents = '';
    return under !== part && top === part;
  })).toBe(true);
});

test('Back leads Home from every screen, and never out of the app', async ({ app }) => {
  await app.getByRole('button', { name: /Do it later/ }).click();
  await app.getByRole('button', { name: 'Cash Set', exact: true }).click();
  await app.getByRole('button', { name: /^Money in and out/ }).click();
  await app.evaluate(() => { document.querySelector('main:last-of-type')?.scrollTo(0, 9999); });
  const back = app.getByRole('button', { name: 'Back', exact: true });
  await back.click();
  await expect(app).toHaveURL(/#\/cash$/);
  await back.click();
  const holdings = app.getByRole('heading', { name: 'Shares' });
  await expect(holdings).toBeVisible();
  // As after signing in to Google: there is a page behind this one, but it isn't the app's.
  await app.goto('./version.json');
  await app.goto('./#/cash');
  await back.click();
  await expect(holdings).toBeVisible();
});

test('a change can be undone from the bar that follows it, or later from the list', async ({ app }) => {
  await app.getByRole('button', { name: /Do it later/ }).click();
  await enterCash(app, '1,234.56');
  await show(app, 'home');
  const cash = app.getByRole('main').getByRole('button', { name: /^Cash.*1,234\.56/ });
  await expect(cash).toBeVisible();
  await app.getByRole('button', { name: 'Undo' }).click();
  await expect(cash).toHaveCount(0);
  await app.getByRole('button', { name: 'Redo' }).click();
  await expect(cash).toBeVisible();
  await app.getByRole('button', { name: 'Dismiss' }).click();
  await expect(app.getByRole('button', { name: 'Undo' })).toHaveCount(0);
  await show(app, 'changes');
  await app.getByRole('button', { name: 'Go back' }).click();
  await show(app, 'home');
  await expect(cash).toHaveCount(0);
});

test('an asset’s value over time is saved, graphed and counted, and totals over a million fit', async ({ app }) => {
  await app.getByRole('button', { name: /Do it later/ }).click();
  await enterCash(app, '1,234,567.89');
  await show(app, 'home');
  // The bar with Undo slides up over Add an asset, and could catch the end of a tap on it.
  await app.getByRole('button', { name: 'Dismiss' }).click();
  await expect(app.getByRole('button', { name: 'Undo' })).toHaveCount(0);
  await app.getByRole('button', { name: 'Add an asset' }).click();
  await app.getByLabel('Name', { exact: true }).fill('Demo flat');
  await app.getByLabel('What it’s worth, $').fill('1,400,000');
  await app.getByLabel('Date of this value').fill('2026-01-10');
  await app.getByRole('button', { name: 'Add asset' }).click();
  await expect(app.getByRole('heading', { name: 'Demo flat' })).toBeVisible();
  await app.getByRole('button', { name: 'Add valuation' }).click();
  await app.getByLabel('What it’s worth, $').fill('1,450,000');
  await app.getByLabel('Date of this value').fill('2026-02-10');
  await app.getByLabel(/^Comment/).fill('Made-up estimate');
  await app.getByRole('button', { name: 'Add valuation' }).click();
  await expect(app.getByRole('button', { name: /\+\$50,000.*\$1,450,000.*Made-up estimate/ })).toBeVisible();
  await expect(app.getByRole('img', { name: 'Demo flat over time' }).locator('canvas').first()).toBeVisible();
  await app.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await app.reload();
  await show(app, 'home');
  const total = app.getByRole('button', { name: /^Total assets/ });
  await expect(total).toContainText('$2,684,568');
  for (const width of [390, 320]) {
    await app.setViewportSize({ width, height: 800 });
    // A new width can draw Home again, so for a moment there may be nothing to measure.
    await expect(async () => {
      const edge = async (part: Locator) => {
        const box = await part.boundingBox({ timeout: 1000 });
        if (!box) throw new Error('Not on the screen.');
        return box.x + box.width;
      };
      const card = await edge(app.locator('[class*="_hero_"]').first());
      expect(card, `${width} wide`).toBeLessThanOrEqual(width);
      for (const part of [total, app.getByRole('button', { name: 'Graph', exact: true })]) expect(await edge(part), `${width} wide`).toBeLessThanOrEqual(card);
    }).toPass({ timeout: 5000 });
  }
});

test('opened from its own icon, setup starts after the step that adds one', async ({ page, context }) => {
  await context.route((url) => url.hostname !== 'localhost', (route) => route.abort());
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'standalone', { value: true });
    const real = window.matchMedia.bind(window);
    window.matchMedia = (query) => (query.includes('display-mode: standalone') ? { ...real(query), matches: true } : real(query));
  });
  await page.goto('./');
  await page.getByRole('button', { name: 'Restore' }).click();
  await expect(page.getByText(/^Step 2 of 10/).filter({ visible: true })).toBeVisible();
  await page.getByRole('button', { name: 'See all the steps' }).filter({ visible: true }).click();
  await expect(page.getByRole('button', { name: /^Keep it handy.*Done$/ })).toBeVisible();
});

test('setup left part way can be finished from Home', async ({ app }) => {
  await expect(app.getByText(/© 2026 Muz/)).toBeVisible();
  await app.getByRole('button', { name: /^Set up/ }).click();
  await app.getByRole('button', { name: 'Next', exact: true }).click();
  await app.getByRole('button', { name: 'Do the rest later' }).click();
  // WebKit reports an error if the page goes while the app is still being stored for offline use.
  await app.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await app.reload();
  await app.getByRole('button', { name: 'Finish setup' }).click();
  await expect(app.getByText(/^Step 2 of/).filter({ visible: true })).toBeVisible();
  await app.getByRole('button', { name: 'See all the steps' }).filter({ visible: true }).click();
  await app.getByRole('button', { name: /Make your first backup/ }).click();
  await app.getByRole('button', { name: 'Skip for now' }).filter({ visible: true }).click();
  await app.getByRole('button', { name: 'Finish without it' }).click();
  await expect(app.getByRole('heading', { name: 'Shares' })).toBeVisible();
  await expect(app.getByRole('button', { name: 'Finish setup' })).toHaveCount(0);
});

test('the gear is in the same place on every screen', async ({ app }) => {
  await app.getByRole('button', { name: /Try the demo/ }).click();
  const gear = app.getByRole('button', { name: 'Settings', exact: true });
  await expect(gear).toBeInViewport();
  // On a phone held sideways, Home is in two columns and the gear ends the first, so the other screens are compared with each other.
  if (await app.evaluate(() => innerWidth >= 600 && innerHeight < 500)) {
    await show(app, 'cash');
    await expect(app.getByRole('button', { name: 'Back', exact: true })).toBeVisible();
  }
  const home = await gear.boundingBox();
  for (const screen of ['cash', 'money', 'watchlist', 'help', 'stock/stock:DEMO1', 'trades/stock:DEMO1']) {
    await show(app, screen);
    // One screen replaces another, so for a moment there may be no gear to measure.
    await expect(async () => {
      const here = await gear.boundingBox({ timeout: 1000 });
      expect(Math.abs((here?.x ?? 0) - (home?.x ?? 0)), screen).toBeLessThanOrEqual(2);
      expect(Math.abs((here?.y ?? 0) - (home?.y ?? 0)), screen).toBeLessThanOrEqual(12);
    }).toPass({ timeout: 5000 });
  }
});

test('several typed trades can be deleted at once, and brought back', async ({ app }) => {
  await app.getByRole('button', { name: /Try the demo/ }).click();
  await show(app, 'trades/stock:DEMO1');
  // More than the one word, because on a wide screen Home is beside this, with a switch named Held.
  const trades = app.getByRole('button', { name: /^(Buy|Sell|Held) ./ });
  await expect(trades.first()).toBeVisible();
  const count = await trades.count();
  await app.getByRole('button', { name: 'Select several to delete' }).click();
  await trades.nth(0).click();
  await trades.nth(1).click();
  await app.getByRole('button', { name: 'Delete 2 trades' }).click();
  await app.getByRole('button', { name: 'Yes, delete 2 trades' }).click();
  await expect(trades).toHaveCount(count - 2);
  await app.getByRole('button', { name: 'Undo' }).click();
  await expect(trades).toHaveCount(count);
});

test('the pages Google asks for open, and lead to each other and the app', async ({ page }) => {
  await page.goto('./about.html');
  await page.getByRole('link', { name: 'Read the privacy policy' }).click();
  await expect(page.getByRole('heading', { name: 'Privacy policy' })).toBeVisible();
  await page.getByRole('link', { name: 'About Muz Portfolio' }).click();
  await page.getByRole('link', { name: 'Open the app' }).click();
  await expect(page.getByRole('button', { name: /Try the demo/ })).toBeVisible();
});

test('a 1D graph fills its width, whichever hours have prices', async ({ app }) => {
  await app.getByRole('button', { name: /Try the demo/ }).click();
  // The demo, like free price history, has almost nothing outside the main session.
  for (const screen of ['ticker/stock:DEMO1', 'stock/stock:DEMO1']) {
    await show(app, screen);
    const graph = app.getByRole('img', { name: /Price chart/ }).last();
    await expect(graph.locator('canvas').first()).toBeVisible();
    await expect.poll(() => graph.evaluate((frame) => {
      const session = frame.querySelector('[class*="_session_"]');
      return (session?.getBoundingClientRect().width ?? 0) / frame.getBoundingClientRect().width;
    }), `${screen} is part blank`).toBeGreaterThan(0.9);
  }
});

test('a stock’s dividends are lines on its graph, and holding one gives the exact amount', async ({ app }) => {
  await app.getByRole('button', { name: /Try the demo/ }).click();
  await show(app, 'stock/stock:DEMO4');
  await app.getByRole('button', { name: '1Y', exact: true }).click();
  const graph = app.getByRole('img', { name: /Price chart/ }).last();
  const lines = graph.locator('[class*="_flow_"]');
  await expect(lines).toHaveCount(3);
  await expect(lines.first()).toContainText('+$24');
  // On a phone held sideways the graph starts below the edge, where a finger can't reach.
  await graph.scrollIntoViewIfNeeded();
  const box = await lines.first().boundingBox();
  if (!box) throw new Error('The line is missing.');
  await app.mouse.move(box.x + 2, box.y + box.height / 2);
  await expect(graph).toContainText('Dividend +$24.00');
});

test('a stock’s buttons are in view on an iPad, and stay put from one stock to the next', async ({ app }) => {
  await app.setViewportSize({ width: 1366, height: 1024 });
  await app.getByRole('button', { name: /Try the demo/ }).click();
  await show(app, 'stock/stock:DEMO1');
  // The largest holding shows beside Home until this one replaces it, and its button can go while it is being measured.
  await expect(app.getByRole('heading', { name: 'DEMO1', exact: true })).toBeVisible();
  const button = app.getByRole('button', { name: 'My buys, sells and dividends' });
  const before = await button.boundingBox();
  expect((before?.y ?? 0) + (before?.height ?? 0)).toBeLessThanOrEqual(1024);
  await app.getByRole('button', { name: 'Next stock' }).click();
  // At once, while its prices are still loading, and after.
  expect((await button.boundingBox())?.y).toBe(before?.y);
  await expect(app.getByRole('img', { name: /Price chart/ }).last().locator('canvas').first()).toBeVisible();
  expect((await button.boundingBox())?.y).toBe(before?.y);
});

test('Help and Settings stay whole at the top of Home, whatever the sync says', async ({ app }) => {
  await app.getByRole('button', { name: /Do it later/ }).click();
  // As if Google Drive was connected earlier.
  await app.evaluate(() => new Promise<void>((resolve, reject) => {
    const opening = indexedDB.open('muz-portfolio');
    opening.onsuccess = () => {
      const saving = opening.result.transaction('settings', 'readwrite');
      saving.objectStore('settings').put({ deviceId: 'made-up', hasJoined: true, sent: null, merged: {}, lastSyncedAt: 1 }, 'drive');
      saving.oncomplete = () => { opening.result.close(); resolve(); };
      saving.onabort = () => reject(saving.error ?? new Error('Nothing was saved.'));
    };
  }));
  await app.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await app.reload();
  await show(app, 'home');
  const words = app.locator('button:visible > [role="status"]').first();
  await expect(words).toBeVisible();
  for (const [width, height] of [[1366, 1024], [1024, 1366], [393, 852]] as const) {
    await app.setViewportSize({ width, height });
    for (const text of ['Syncing', 'Update needed', 'Sync problem']) {
      // Turning the screen draws Home again, so this looks until it has settled.
      await expect.poll(() => words.evaluate((element, value) => {
        element.textContent = value;
        const home = element.closest('main')?.getBoundingClientRect().right ?? 0;
        const rights = [...document.querySelectorAll('button[aria-label="Settings"]')].map((button) => button.getBoundingClientRect().right).filter((right) => right > 0);
        return Math.min(...rights) - home;
      }, text), `${text} at ${width} wide`).toBeLessThanOrEqual(0);
    }
  }
});

test('the amount on Cash and shares is still there after reopening', async ({ app }) => {
  await app.getByRole('button', { name: /Do it later/ }).click();
  await enterCash(app, '5,000');
  await show(app, 'cash-and-shares');
  await app.getByRole('button', { name: /^Type the amount/ }).click();
  await app.getByLabel('Raise from shares, $').pressSequentially('-3250');
  await app.getByRole('button', { name: 'Use this amount' }).click();
  await expect(app.getByText('Kept for next time.')).toBeVisible();
  await app.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await app.reload();
  await expect(app.getByRole('slider')).toHaveAttribute('aria-valuetext', 'Buy $3,250');
  await expect(app.getByText(/^Your amount from last time/)).toBeVisible();
});

test('what is typed is still there after reopening', async ({ app }) => {
  await app.getByRole('button', { name: /Do it later/ }).click();
  await enterCash(app, '1,234.56');
  await expect(app.getByText('$1,234.56').first()).toBeVisible();
  // Reloading while the service worker is still being fetched is reported as an error by WebKit.
  await app.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await app.reload();
  await expect(app.getByText('$1,234.56').first()).toBeVisible();
});

/** Makes a passphrase and a backup, and gives back the file. */
async function backUpToFile(app: Page): Promise<string> {
  await show(app, 'backup');
  await app.getByRole('button', { name: /my own|type your own/i }).click();
  await app.getByLabel('Your own passphrase').fill(PASSPHRASE);
  await app.locator('[name="password"]').fill(PASSPHRASE);
  await app.getByRole('checkbox').check();
  await app.locator('form button[type="submit"]').click();
  const download = app.waitForEvent('download');
  await app.getByRole('button', { name: 'Back up to a file' }).click();
  const file = await (await download).path();
  await app.getByRole('button', { name: 'Yes, it saved' }).click();
  await expect(app.getByText('Backed up', { exact: true })).toBeVisible();
  return file;
}

test('a backup file brings everything back, and a wrong passphrase changes nothing', async ({ app }) => {
  await app.getByRole('button', { name: /Do it later/ }).click();
  await enterCash(app, '1,234.56');
  const file = await backUpToFile(app);

  await enterCash(app, '99');
  await expect(app.getByText('$99.00').first()).toBeVisible();
  await show(app, 'restore');
  await app.locator('input[type="file"]').setInputFiles(file);
  await app.locator('[name="password"]').fill('not the right words');
  await app.getByRole('button', { name: 'Unlock and check' }).click();
  await expect(app.getByText(/That passphrase doesn’t open this backup/)).toBeVisible();
  await app.locator('[name="password"]').fill(PASSPHRASE);
  await app.getByRole('button', { name: 'Unlock and check' }).click();
  await app.getByRole('button', { name: /Replace|Restore/ }).last().click();
  await show(app, 'cash');
  await expect(app.getByText('$1,234.56').first()).toBeVisible();
});

test('damaged data is kept aside, and a backup takes its place', async ({ app }) => {
  await app.getByRole('button', { name: /Do it later/ }).click();
  await enterCash(app, '1,234.56');
  const file = await backUpToFile(app);
  await app.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  /** Damages the data if asked, and says what is saved under each name. */
  const saved = (isDamaging: boolean) => app.evaluate((damage) => new Promise<Record<string, string>>((resolve) => {
    const opening = indexedDB.open('muz-portfolio');
    opening.onsuccess = () => {
      const transaction = opening.result.transaction('portfolio', 'readwrite');
      const store = transaction.objectStore('portfolio');
      const reading = store.get('current');
      reading.onsuccess = () => {
        if (damage) store.put({ ...(reading.result as object), portfolio: 'damaged' }, 'current');
      };
      const names = store.getAllKeys();
      const values = store.getAll();
      transaction.oncomplete = () => {
        opening.result.close();
        resolve(Object.fromEntries(names.result.map((name, place) => [String(name), JSON.stringify(values.result[place])])));
      };
    };
  }), isDamaging);
  await saved(true);
  await reloadAndSettle(app);
  await expect(app.getByRole('heading', { name: 'Get your data back' })).toBeVisible();
  // Looking changes nothing.
  await reloadAndSettle(app);
  expect((await saved(false))['current']).toContain('"damaged"');

  await app.locator('input[type="file"]').setInputFiles(file);
  await app.locator('[name="password"]').fill(PASSPHRASE);
  await app.getByRole('button', { name: 'Unlock and check' }).click();
  await app.getByRole('button', { name: 'Restore', exact: true }).click();
  await show(app, 'cash');
  await expect(app.getByText('$1,234.56').first()).toBeVisible();
  const after = await saved(false);
  expect(after['current']).toContain('1234.56');
  expect(Object.entries(after).filter(([name]) => name.startsWith('unreadable-')).map(([, value]) => value)).toEqual([expect.stringContaining('"damaged"')]);
  await reloadAndSettle(app);
  await expect(app.getByText('$1,234.56').first()).toBeVisible();
});

test('it opens without a connection', async ({ app, context, browserName }) => {
  test.skip(browserName === 'webkit', 'Playwright can’t take WebKit offline once a service worker is running.');
  await app.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => app.evaluate(() => navigator.serviceWorker.controller !== null || caches.keys().then((keys) => keys.length > 0))).toBe(true);
  await context.setOffline(true);
  await app.reload();
  await app.getByRole('button', { name: /Try the demo/ }).click();
  await show(app, 'stock/stock:DEMO1');
  await expect(app.locator('canvas').first()).toBeVisible();
});

test('turning the phone keeps the whole graph, latest prices included', async ({ app }) => {
  await app.getByRole('button', { name: /Try the demo/ }).click();
  await app.setViewportSize({ width: 932, height: 430 });
  await show(app, 'stock/stock:DEMO1');
  await app.getByRole('button', { name: '5Y', exact: true }).first().click();
  // Resting on the graph would show the price there instead.
  await app.mouse.move(0, 0);
  // The highest and lowest points show only while they are in view, so their places say how much of the graph is.
  const places = () => app.locator('[class*="_mark_"]').evaluateAll((marks) => {
    const width = document.querySelector('[class*="_canvas_"]')?.clientWidth ?? 1;
    // Adding 0 turns -0 into 0, because both are the left edge.
    return marks.map((mark) => (Math.round((Number.parseFloat((mark as HTMLElement).style.left) / width) * 100) + 0) / 100).join(' ');
  });
  await expect.poll(places).toMatch(/ /);
  const before = await places();
  for (const size of [{ width: 800, height: 430 }, { width: 430, height: 932 }, { width: 932, height: 430 }]) {
    await app.setViewportSize(size);
    await expect.poll(places).toBe(before);
  }
});

test('a button shows that it is pressed', async ({ app }) => {
  const button = app.getByRole('button', { name: /Do it later/ });
  const look = () => button.evaluate((element) => Number(getComputedStyle(element).opacity));
  expect(await look()).toBe(1);
  await button.hover();
  await app.mouse.down();
  expect(await look()).toBe(0.5);
  await app.mouse.up();
  await expect(button).toBeHidden();
});
