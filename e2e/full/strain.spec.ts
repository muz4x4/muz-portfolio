import { expect, test } from '@playwright/test';

test.beforeEach(async ({ context }) => {
  await context.route((url) => url.hostname !== 'localhost', (route) => route.abort());
});

test('it opens on a slow phone with a slow connection', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Only Chromium can be slowed down.');
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await session.send('Network.enable');
  // About what a weak 3G signal gives.
  await session.send('Network.emulateNetworkConditions', { offline: false, latency: 400, downloadThroughput: 60_000, uploadThroughput: 30_000 });
  await page.goto('./');
  await expect(page.getByRole('button', { name: /Try the demo/ })).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: /Try the demo/ }).click();
  await expect(page.getByRole('heading', { name: 'Portfolio' })).toBeVisible({ timeout: 15_000 });
});

test('eight years of trades open, with dates in the device’s own style', async ({ page, locale }) => {
  await page.goto('./');
  await page.getByRole('button', { name: /Do it later/ }).click();
  await page.evaluate(() => { location.hash = '#/cash'; });
  await page.getByLabel('New cash balance, $').fill('1000');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('$1,000.00').first()).toBeVisible();
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const opening = indexedDB.open('muz-portfolio');
    opening.onsuccess = () => {
      const transaction = opening.result.transaction('portfolio', 'readwrite');
      const store = transaction.objectStore('portfolio');
      const reading = store.get('current');
      reading.onsuccess = () => {
        const saved = reading.result as { portfolio: Record<string, unknown> };
        const stocks = Array.from({ length: 15 }, (_, index) => ({ id: `stock:DEMO${index}`, kind: 'stock', symbol: `DEMO${index}`, name: `Demo Company ${index}`, currency: 'USD', priceSource: 'feed' }));
        const trades = Array.from({ length: 3_000 }, (_, index) => ({
          id: `t${index}`, instrumentId: `stock:DEMO${index % 15}`, side: 'buy', units: 1, priceEach: 10, totalHome: 15,
          date: new Date(Date.UTC(2016, 0, 1 + index)).toISOString().slice(0, 10), reference: `R${index}`, source: 'file', enteredAt: index + 1,
        }));
        const { portfolio } = saved;
        store.put({ ...saved, portfolio: { ...portfolio, instruments: Object.fromEntries(stocks.map((stock) => [stock.id, stock])), trades } }, 'current');
      };
      transaction.oncomplete = () => { opening.result.close(); resolve(); };
      transaction.onabort = () => reject(transaction.error ?? new Error('Nothing was saved.'));
    };
  }));
  await page.evaluate(() => { location.hash = '#/trades/stock%3ADEMO1'; });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'DEMO1 transactions' })).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole('button', { name: /^Buy(?!s)/ })).toHaveCount(200);
  // The newest one's date is the same day in every time zone.
  await expect(page.getByText(locale === 'en-US' ? 'Mar 5, 2024' : '5 Mar 2024').first()).toBeVisible();
  await page.evaluate(() => { location.hash = '#/graph/value'; });
  await expect(page.getByRole('heading', { name: 'Portfolio value' })).toBeVisible({ timeout: 10_000 });
});
