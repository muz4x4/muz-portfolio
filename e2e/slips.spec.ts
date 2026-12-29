import { expect, test, type Browser, type Page } from '@playwright/test';

/** Made-up screenshots in the shape of IG's page for one trade, read by the real reader. */
interface MadeUpSlip { name: string; rows: [string, string][] }

const BUY: MadeUpSlip = {
  name: 'Demo Company One (24 Hours)',
  rows: [
    ['ISIN', 'US0000000002'], ['Direction', 'BUY'], ['Quantity', '100'], ['Price', '1000'], ['Consideration', '-$1,000.00'], ['Commission', '$0.00'],
    ['Charges', 'A$0.00'], ['Total Value', '-A$1,500.00'], ['Trade Date', '05-01-2026 15:30:00'], ['Settled?', 'Yes'], ['Settlement Date', '06-01-2026'],
    ['Order Type', 'LIMIT'], ['Venue', 'XLON'], ['Reference', 'DEMO1:1000001~1001'],
  ],
};
const change = (slip: MadeUpSlip, values: Record<string, string>): MadeUpSlip => ({ ...slip, rows: slip.rows.map(([label, value]) => [label, values[label] ?? value]) });
const SELL = change(BUY, { Direction: 'SELL', Quantity: '-40', Price: '1250', Consideration: '$500.00', 'Total Value': 'A$750.00', 'Trade Date': '07-01-2026 16:00:00', 'Settlement Date': '08-01-2026', Reference: 'DEMO1:1000002~1002' });
/** Its units and price don't make its consideration, so the app has to doubt it. */
const ODD = change(BUY, { Quantity: '70', Reference: 'DEMO1:1000003~1003' });

async function pictureOf(browser: Browser, { name, rows }: MadeUpSlip): Promise<Buffer> {
  const page = await browser.newPage({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 3 });
  const lines = rows.map(([label, value]) => `<p><span>${label}</span><span>${value}</span></p>`).join('');
  await page.setContent(`<style>body { margin: 0; padding: 220px 16px; background: #18222b; color: #fff; font: 17px -apple-system, 'Helvetica Neue', Arial, sans-serif } p { margin: 0 0 13px; display: flex; justify-content: space-between } h1 { font: inherit; text-align: center; margin: 0 0 13px }</style><h1>${name}</h1>${lines}`);
  const picture = await page.screenshot();
  await page.close();
  return picture;
}

async function openLoadFiles(page: Page): Promise<void> {
  await page.context().route((url) => url.hostname !== 'localhost', (route) => route.abort());
  await page.goto('./');
  await page.getByRole('button', { name: /Do it later/ }).click();
  await page.evaluate(() => { location.hash = '#/load-files'; });
}

test('several IG screenshots are read on the device, checked one by one, and saved without the pictures', async ({ page, browser }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await openLoadFiles(page);
  const files = await Promise.all([BUY, SELL, ODD].map(async (slip, index) => ({ name: `shot-${index + 1}.png`, mimeType: 'image/png', buffer: await pictureOf(browser, slip) })));
  await page.locator('input[type=file]').setInputFiles(files);
  await page.getByRole('button', { name: 'Process' }).click();

  await expect(page.getByRole('heading', { name: 'Buy 100 Demo Company One' })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText('$1,500.00', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Yes, it’s right' }).click();
  await expect(page.getByRole('heading', { name: 'Sell 40 Demo Company One' })).toBeVisible();
  await expect(page.locator('dd', { hasText: /^US\$12\.5$/ })).toBeVisible();
  await page.getByRole('button', { name: 'Yes, it’s right' }).click();
  await expect(page.getByText(/don’t multiply/)).toBeVisible();
  await page.getByRole('button', { name: 'Leave this one out' }).click();

  await page.getByRole('textbox', { name: 'Which stock is this?' }).fill('DEMA');
  await page.getByRole('button', { name: /DEMA/ }).first().click();
  await page.getByRole('button', { name: 'These are right' }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Loaded and saved.')).toBeVisible();

  const saved = await page.evaluate(() => new Promise<string>((resolve, reject) => {
    const opening = indexedDB.open('muz-portfolio');
    opening.onerror = () => reject(new Error('The data could not be opened.'));
    opening.onsuccess = () => {
      const stores = [...opening.result.objectStoreNames];
      const reading = opening.result.transaction(stores);
      const all = stores.map((store) => reading.objectStore(store).getAll());
      reading.oncomplete = () => resolve(JSON.stringify(all.map(({ result }) => result as unknown)));
    };
  }));
  expect(saved).toContain('"totalHome":750');
  expect(saved).not.toContain('data:image');
  expect(saved).not.toContain('"units":70');
  expect(errors).toEqual([]);
});
