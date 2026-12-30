import { expect, test } from '@playwright/test';

/** Made-up replies in the shape Financial Modeling Prep documents. */
const LEVELS: Record<string, number> = { '^GSPC': 6500.25, '^IXIC': 21000.5, '^AXJO': 8400 };
const TOO_MANY = '^RUT';

test('an indicator shows its name, or says why it has no level, and the plan can be asked for more', async ({ page, context }) => {
  test.setTimeout(60_000);
  await context.route((url) => url.hostname !== 'localhost', (route) => {
    const url = new URL(route.request().url());
    const symbol = url.searchParams.get('symbol') ?? '';
    if (url.hostname !== 'financialmodelingprep.com') return route.abort();
    if (symbol === TOO_MANY) return route.fulfill({ status: 429, json: {} });
    const price = LEVELS[symbol];
    if (price === undefined) return route.fulfill({ status: 402, json: {} });
    if (url.pathname.endsWith('/quote')) return route.fulfill({ json: [{ symbol, price, previousClose: price - 10, timestamp: Math.floor(Date.now() / 1000) }] });
    return route.fulfill({ json: [{ date: '2026-01-06', open: price, high: price, low: price, close: price, volume: 1 }, { date: '2026-01-05', open: 1, high: 1, low: 1, close: price - 10, volume: 1 }] });
  });
  await page.goto('./');
  await page.getByRole('button', { name: /Do it later/ }).click();
  await page.evaluate(() => { location.hash = '#/keys'; });
  await page.getByLabel('Financial Modeling Prep key').fill('made-up-key');
  await page.getByRole('button', { name: 'Test and save' }).last().click();
  await expect(page.getByText('Key works ✓')).toBeVisible();

  await page.evaluate(() => { location.hash = '#/indicators'; });
  const box = page.getByLabel('Name or symbol');
  for (const symbol of ['^IXIC', '^TNX', TOO_MANY]) {
    await box.fill(symbol);
    await page.getByRole('button', { name: symbol === '^IXIC' ? /^Nasdaq Composite/ : `Add ${symbol}` }).click();
    await expect(box).toHaveValue('');
  }
  await page.evaluate(() => { location.hash = '#/home'; });
  await expect(page.getByRole('button', { name: /^Nasdaq Composite.*21,000\.50/s })).toBeVisible();
  await expect(page.getByRole('button', { name: /^US 10-year yield.*Not in your plan/s })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Russell 2000.*Limit reached/s })).toBeVisible();
  await page.getByRole('button', { name: /^US 10-year yield/ }).click();
  await expect(page.getByText(/refused this index/)).toBeVisible();
});

test('the plan is asked which other indicators it has', async ({ page, context }) => {
  test.setTimeout(60_000);
  await context.route((url) => url.hostname !== 'localhost', (route) => {
    const url = new URL(route.request().url());
    const price = LEVELS[url.searchParams.get('symbol') ?? ''];
    if (url.hostname !== 'financialmodelingprep.com') return route.abort();
    return price === undefined ? route.fulfill({ status: 402, json: {} }) : route.fulfill({ json: [{ price, previousClose: price, timestamp: Math.floor(Date.now() / 1000) }] });
  });
  await page.goto('./');
  await page.getByRole('button', { name: /Do it later/ }).click();
  await page.evaluate(() => { location.hash = '#/keys'; });
  await page.getByLabel('Financial Modeling Prep key').fill('made-up-key');
  await page.getByRole('button', { name: 'Test and save' }).last().click();
  await expect(page.getByText('Key works ✓')).toBeVisible();
  await page.evaluate(() => { location.hash = '#/indicators'; });
  await page.getByRole('button', { name: 'See what else my plan has' }).click();
  await expect(page.getByText(/^Checked\. Your plan has 1 more/)).toBeVisible({ timeout: 40_000 });
  await expect(page.getByRole('button', { name: /^S&P\/ASX 200/ })).toBeVisible();
});
