import { expect, test } from '@playwright/test';

/** Made-up replies in the shape Financial Modeling Prep documents. */
const LEVELS: Record<string, number> = { '^GSPC': 6500.25, '^IXIC': 21000.5 };
const TOO_MANY = '^RUT';

test('an indicator shows its name, or says why it has no level', async ({ page, context }) => {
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
    await page.getByRole('button', { name: symbol === '^TNX' ? `Add ${symbol}` : symbol === '^IXIC' ? /^Nasdaq Composite/ : /^Russell 2000/ }).click();
    await expect(box).toHaveValue('');
  }
  await page.evaluate(() => { location.hash = '#/home'; });
  await expect(page.getByRole('button', { name: /^Nasdaq Composite.*21,000\.50/s })).toBeVisible();
  await expect(page.getByRole('button', { name: /^\^TNX.*Not in your plan/s })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Russell 2000.*Limit reached/s })).toBeVisible();
  await page.getByRole('button', { name: /^\^TNX/ }).click();
  await expect(page.getByText(/refused this index/)).toBeVisible();
});

test('setup asks for the indicators key, and saves it', async ({ page, context }) => {
  await context.route((url) => url.hostname !== 'localhost', (route) => {
    const url = new URL(route.request().url());
    if (url.hostname !== 'financialmodelingprep.com') return route.abort();
    return route.fulfill({ json: [{ symbol: '^GSPC', price: 6500.25, previousClose: 6490, timestamp: Math.floor(Date.now() / 1000) }] });
  });
  await page.goto('./');
  await page.getByRole('button', { name: /^5\s*Market indicators/ }).click();
  await expect(page.getByText(/^Step 5 of 10/)).toBeVisible();
  await page.getByLabel('Financial Modeling Prep key').fill('made-up-key');
  await page.getByRole('button', { name: 'Test and save' }).click();
  await expect(page.getByText('Key works ✓')).toBeVisible();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Choose a passphrase' }).filter({ visible: true })).toBeVisible();
  await page.getByRole('button', { name: 'See all the steps' }).filter({ visible: true }).click();
  await expect(page.getByRole('button', { name: /^Market indicators.*Done$/ })).toBeVisible();
});
