import type { Browser } from '@playwright/test';

/** Made-up screenshots in the shape of IG's page for one trade, read by the real reader. */
export interface MadeUpSlip { name: string; rows: [string, string][] }

export const BUY: MadeUpSlip = {
  name: 'Demo Company One (24 Hours)',
  rows: [
    ['ISIN', 'US0000000002'], ['Direction', 'BUY'], ['Quantity', '100'], ['Price', '1000'], ['Consideration', '-$1,000.00'], ['Commission', '$0.00'],
    ['Charges', 'A$0.00'], ['Total Value', '-A$1,500.00'], ['Trade Date', '05-01-2026 15:30:00'], ['Settled?', 'Yes'], ['Settlement Date', '06-01-2026'],
    ['Order Type', 'LIMIT'], ['Venue', 'XLON'], ['Reference', 'DEMO1:1000001~1001'],
  ],
};
export const change = (slip: MadeUpSlip, values: Record<string, string>): MadeUpSlip => ({ ...slip, rows: slip.rows.map(([label, value]) => [label, values[label] ?? value]) });
export async function pictureOf(browser: Browser, { name, rows }: MadeUpSlip): Promise<Buffer> {
  const page = await browser.newPage({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 3 });
  const lines = rows.map(([label, value]) => `<p><span>${label}</span><span>${value}</span></p>`).join('');
  await page.setContent(`<style>body { margin: 0; padding: 220px 16px; background: #18222b; color: #fff; font: 17px -apple-system, 'Helvetica Neue', Arial, sans-serif } p { margin: 0 0 13px; display: flex; justify-content: space-between } h1 { font: inherit; text-align: center; margin: 0 0 13px }</style><h1>${name}</h1>${lines}`);
  const picture = await page.screenshot();
  await page.close();
  return picture;
}
