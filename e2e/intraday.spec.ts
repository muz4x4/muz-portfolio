import { expect, test, type Page } from '@playwright/test';

/** Friday evening in Brisbane, before the market opens in New York. The last session was Thursday's. */
const NOW = Date.parse('2026-01-09T10:00:00Z');
const STOCKS = 5;

/** Five sessions of made-up prices, five minutes apart, newest first as Twelve Data sends them. */
function week(): { datetime: string; close: string; volume: string }[] {
  const bars = ['2026-01-02', '2026-01-05', '2026-01-06', '2026-01-07', '2026-01-08'].flatMap((date, day) =>
    Array.from({ length: 78 }, (_, bar) => {
      const time = new Date(Date.parse(`${date}T14:30:00Z`) + bar * 300_000);
      return { datetime: time.toISOString().slice(0, 19).replace('T', ' '), close: String(10 + day + Math.sin(bar / 9)), volume: '100' };
    }));
  return bars.reverse();
}

/** Saves made-up holdings and a made-up price key, as if set up earlier. */
async function setUp(page: Page): Promise<void> {
  await page.goto('./');
  await page.getByRole('button', { name: /Do it later/ }).click();
  await page.evaluate(() => { location.hash = '#/cash'; });
  await page.getByLabel('New cash balance, $').fill('1000');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('$1,000.00').first()).toBeVisible();
  await page.evaluate((count) => new Promise<void>((resolve, reject) => {
    const opening = indexedDB.open('muz-portfolio');
    opening.onsuccess = () => {
      const transaction = opening.result.transaction(['portfolio', 'settings'], 'readwrite');
      transaction.objectStore('settings').put('made-up-key', 'twelveDataKey');
      const store = transaction.objectStore('portfolio');
      const reading = store.get('current');
      reading.onsuccess = () => {
        const saved = reading.result as { portfolio: Record<string, unknown> };
        const stocks = Array.from({ length: count }, (_, index) => ({ id: `stock:DEMO${index}`, kind: 'stock', symbol: `DEMO${index}`, name: `Demo Company ${index}`, currency: 'USD', priceSource: 'feed' }));
        const trades = stocks.map(({ id }, index) => ({ id: `t${index}`, instrumentId: id, side: 'buy', units: 10, priceEach: 10, totalHome: 150, date: '2025-06-02', reference: null, source: 'typed', enteredAt: index + 1 }));
        store.put({ ...saved, portfolio: { ...saved.portfolio, instruments: Object.fromEntries(stocks.map((stock) => [stock.id, stock])), trades } }, 'current');
      };
      transaction.oncomplete = () => { opening.result.close(); resolve(); };
      transaction.onabort = () => reject(transaction.error ?? new Error('Nothing was saved.'));
    };
  }), STOCKS);
}

test('1D and 5D graphs open from saved prices, with nothing to download while the market is closed', async ({ page, context }) => {
  const asked: string[] = [];
  let isOnline = true;
  await page.clock.install({ time: NOW });
  await context.route((url) => url.hostname !== 'localhost', async (route) => {
    const url = new URL(route.request().url());
    if (!isOnline || url.hostname !== 'api.twelvedata.com') return route.abort();
    if (url.pathname === '/price') return route.fulfill({ json: { price: '0.7' } });
    if (url.searchParams.get('interval') === '1day') return route.fulfill({ json: { status: 'ok', values: [{ datetime: '2026-01-08', close: '14', volume: '100' }] } });
    asked.push(url.searchParams.get('symbol') ?? '');
    return route.fulfill({ json: { status: 'ok', values: week() } });
  });
  await setUp(page);
  const graph = page.getByRole('img', { name: /over time/ }).last();

  // Opening the app fetches each stock once, before any graph is opened.
  await page.evaluate(() => { location.hash = '#/home'; });
  await page.reload();
  await expect.poll(() => asked.length).toBe(STOCKS);

  await page.evaluate(() => { location.hash = '#/graph/value'; });
  await expect(graph).toBeVisible();
  await page.getByRole('button', { name: '5D' }).last().click();
  await expect(graph).toBeVisible();
  // Each opening starts on 1D, whatever was chosen last.
  await page.reload();
  await expect(page.getByRole('button', { name: '1D' }).last()).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: '5D' }).last().click();
  await expect(graph).toBeVisible();
  await expect(page.getByText(/updating/)).toHaveCount(0);
  expect(asked).toHaveLength(STOCKS);

  // The next session has begun and nothing can be reached, so the graph says how old it is.
  isOnline = false;
  await page.clock.fastForward('05:00:00');
  await page.reload();
  await page.getByRole('button', { name: '5D' }).last().click();
  await expect(graph).toBeVisible();
  await expect(page.getByText(/^Saved /)).toBeVisible();
  await page.getByRole('button', { name: '1D' }).last().click();
  await expect(page.getByText(/^Earlier day, saved /)).toBeVisible();
});

test('a 1D graph waits for the main session, and says so if it can’t be had', async ({ page, context }) => {
  /** Thursday evening in New York. The app was opened only after the close. */
  const EVENING = Date.parse('2026-01-08T23:00:00Z');
  let refuse: () => void = () => undefined;
  const isRefused = new Promise<void>((resolve) => { refuse = resolve; });
  await page.clock.install({ time: EVENING });
  await context.route((url) => url.hostname !== 'localhost', async (route) => {
    if (new URL(route.request().url()).searchParams.get('interval') === '5min') await isRefused;
    await route.abort().catch(() => undefined);
  });
  await setUp(page);
  await page.evaluate((now) => new Promise<void>((resolve, reject) => {
    const opening = indexedDB.open('muz-portfolio');
    opening.onsuccess = () => {
      const saving = opening.result.transaction('settings', 'readwrite');
      const quote = { price: 14, time: now - 7_200_000, previousClose: 13, delivery: 'live', extended: { price: 15, time: now - 60_000, session: 'after-hours' } };
      saving.objectStore('settings').put([['stock:DEMO0', quote]], 'lastQuotes');
      saving.oncomplete = () => { opening.result.close(); resolve(); };
      saving.onabort = () => reject(saving.error ?? new Error('Nothing was saved.'));
    };
  }), EVENING);
  await page.evaluate(() => { location.hash = '#/stock/stock:DEMO0'; });
  await page.reload();
  await expect(page.getByText(/Getting prices…/)).toBeVisible();
  await expect(page.getByRole('img', { name: /Price chart/ })).toHaveCount(0);
  refuse();
  await expect(page.getByRole('img', { name: /Price chart/ }).last()).toBeVisible();
  await expect(page.getByText('Only prices seen while the app was open')).toBeVisible();
});

test('a 1D graph of early prices alone still has its dashed line', async ({ page, context }) => {
  /** Friday, an hour and a half before the market opens in New York. */
  const EARLY = Date.parse('2026-01-09T13:00:00Z');
  await page.clock.install({ time: EARLY });
  await context.route((url) => url.hostname !== 'localhost', async (route) => {
    const url = new URL(route.request().url());
    if (url.hostname !== 'api.twelvedata.com') return route.abort();
    return url.searchParams.get('interval') === '5min' ? route.fulfill({ json: { status: 'ok', values: week() } }) : route.abort();
  });
  await setUp(page);
  await page.evaluate((now) => new Promise<void>((resolve, reject) => {
    const opening = indexedDB.open('muz-portfolio');
    opening.onsuccess = () => {
      const saving = opening.result.transaction(['settings', 'samples'], 'readwrite');
      const points = Array.from({ length: 24 }, (_, index) => ({ time: now - (24 - index) * 300_000, price: 14 + Math.sin(index / 5) / 2 }));
      const quote = { price: 14, time: Date.parse('2026-01-08T21:00:00Z'), previousClose: 13, delivery: 'live', extended: { price: 14.2, time: now - 60_000, session: 'pre-market' } };
      saving.objectStore('settings').put([['stock:DEMO0', quote]], 'lastQuotes');
      saving.objectStore('samples').put({ points, savedAt: now }, 'stock:DEMO0');
      saving.oncomplete = () => { opening.result.close(); resolve(); };
      saving.onabort = () => reject(saving.error ?? new Error('Nothing was saved.'));
    };
  }), EARLY);
  await page.evaluate(() => { location.hash = '#/stock/stock:DEMO0'; });
  await page.reload();
  const graph = page.getByRole('img', { name: /Price chart/ }).last();
  await expect(graph.getByText(/^High /)).toBeVisible();
  await expect(graph.getByText('Prev close US$14.00')).toBeVisible();
});
