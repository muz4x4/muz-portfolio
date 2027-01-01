/**
 * Takes every picture in Help again, from the built app and made-up data only: `npm run build && npm run pictures`.
 * Run it after a change to a screen that Help shows. Each picture is named in `HelpPicture`'s sizes file,
 * so the page keeps its shape while they load. The demo's bar and purple are left out, so they match real use.
 */
import { chromium, type Browser, type Locator, type Page } from '@playwright/test';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { preview } from 'vite';
import { BUY, pictureOf } from '../e2e/madeUpSlip.ts';

const FOLDER = 'src/features/help/pictures';
const PHONE = { width: 390, height: 800 };
const TABLET = { width: 1180, height: 820 };
const PASSPHRASE = 'made up words only';
/** How often the demo's prices move, as in `demoMarket.ts`. */
const DEMO_TICK = 1_500;
const HIDE_DEMO = '[class*="_demoBar_"], [class*="_demo_"] { display: none !important }';

type Shoot = (name: string, options?: { rings?: Locator[]; from?: Locator; to?: Locator; badges?: 'above' | 'below' }) => Promise<void>;
type Scene = (page: Page, shoot: Shoot) => Promise<void>;

const sizes: Record<string, [width: number, height: number]> = {};

const show = async (page: Page, screen: string) => {
  await page.evaluate((hash) => { location.hash = hash; }, `#/${screen}`);
  // Long enough for a chart to load its prices and settle.
  await page.waitForTimeout(1200);
};
const button = (page: Page, name: string | RegExp) => page.getByRole('button', typeof name === 'string' ? { name, exact: true } : { name });

/** Numbered marks on what the words beside the picture explain. */
async function mark(rings: Locator[], isBelow: boolean): Promise<void> {
  for (const [index, ring] of rings.entries()) {
    await ring.first().evaluate((element, { number, isBelow }) => {
      const { left, top, width, height } = element.getBoundingClientRect();
      const box = document.createElement('div');
      box.className = 'help-mark';
      box.style.cssText = `position:fixed;z-index:99;left:${left - 2}px;top:${top - 2}px;width:${width + 4}px;height:${height + 4}px;border:2.5px solid #ffd23f;border-radius:12px`;
      const x = isBelow ? left + width / 2 - 11 : Math.min(Math.max(left - 11, 1), innerWidth - 24);
      const badge = document.createElement('b');
      badge.className = 'help-mark';
      badge.textContent = String(number);
      badge.style.cssText = `position:fixed;z-index:100;left:${x}px;top:${isBelow ? top + height - 9 : Math.max(top - 11, 1)}px;width:23px;height:23px;border-radius:12px;background:#ffd23f;color:#15161c;font:700 14px/23px sans-serif;text-align:center`;
      document.body.append(box, badge);
    }, { number: index + 1, isBelow });
  }
}

/** WebP is about a third of the size of PNG here, and the browser can write it without another library. */
async function toWebp(page: Page, png: Buffer): Promise<{ data: Buffer; width: number; height: number }> {
  const { url, width, height } = await page.evaluate(async (source) => {
    const image = new Image();
    image.src = `data:image/png;base64,${source}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.getContext('2d')?.drawImage(image, 0, 0);
    return { url: canvas.toDataURL('image/webp', 0.82), width: image.width, height: image.height };
  }, png.toString('base64'));
  return { data: Buffer.from(url.split(',')[1] ?? '', 'base64'), width, height };
}

async function run(browser: Browser, address: string, scene: Scene, viewport: { width: number; height: number }, isDemo: boolean): Promise<void> {
  const context = await browser.newContext({ viewport, deviceScaleFactor: viewport === TABLET ? 1.5 : 2, locale: 'en-AU', timezoneId: 'Australia/Brisbane', serviceWorkers: 'block' });
  const { origin } = new URL(address);
  await context.route((url) => url.origin !== origin && url.protocol.startsWith('http'), (route) => route.abort());
  const page = await context.newPage();
  // The demo's prices stand still, so the figures in one picture add up with those in the next.
  if (isDemo) {
    await page.addInitScript((tick) => {
      const start = window.setInterval.bind(window);
      window.setInterval = ((run: () => void, wait?: number) => (wait === tick ? 0 : start(run, wait))) as typeof window.setInterval;
    }, DEMO_TICK);
  }
  await page.goto(address);
  if (isDemo) {
    await button(page, /Try the demo/).click();
    await page.addStyleTag({ content: HIDE_DEMO });
    await page.locator('[data-mode="demo"]').evaluate((shell) => { shell.setAttribute('data-mode', 'real'); });
  }
  const shoot: Shoot = async (name, { rings = [], from, to, badges = 'above' } = {}) => {
    // Resting on a chart would show the price there.
    await page.mouse.move(0, 0);
    await mark(rings, badges === 'below');
    const top = from ? Math.max(0, ((await from.first().boundingBox())?.y ?? 0) - 10) : 0;
    const end = to ? await to.first().boundingBox() : null;
    const bottom = end ? Math.min(viewport.height, end.y + end.height + (badges === 'below' ? 14 : 6)) : viewport.height;
    const { data, width, height } = await toWebp(page, await page.screenshot({ clip: { x: 0, y: top, width: viewport.width, height: bottom - top } }));
    writeFileSync(`${FOLDER}/${name}.webp`, data);
    sizes[name] = [width, height];
    await page.locator('.help-mark').evaluateAll((marks) => { marks.forEach((each) => { each.remove(); }); });
  };
  await scene(page, shoot);
  await context.close();
}

const demoTablet: Scene = async (page, shoot) => {
  await show(page, 'stock/stock:DEMO3');
  await button(page, '6M').first().click();
  await page.waitForTimeout(800);
  await shoot('ipad');
};

const demoHome: Scene = async (page, shoot) => {
  await page.waitForTimeout(1200);
  await shoot('home');
  const card = page.locator('[class*="_hero_"]');
  await shoot('home-parts', {
    rings: [page.locator('[class*="_total_"]'), button(page, /^Cash/), button(page, 'Graph'), button(page, 'Profit so far'), button(page, /^Total assets/), page.getByRole('group').first(), button(page, 'Shares'), page.getByRole('group', { name: 'Shares show' }), button(page, /^Order:/), button(page, /^DEMO2/)],
    to: button(page, /^DEMO7/),
  });
  await button(page, 'Profit so far').click();
  // Lets the button that was pressed stop being dim.
  await page.waitForTimeout(400);
  await shoot('profit-split', { from: card, to: card });
  await button(page, 'Profit so far').click();
  await page.locator('main').evaluate((main) => { main.scrollTo(0, main.scrollHeight); });
  await page.getByText(/No longer held/).click();
  await page.locator('main').evaluate((main) => { main.scrollTo(0, main.scrollHeight); });
  await page.waitForTimeout(400);
  await shoot('home-lists', { from: button(page, 'Assets') });
};

const demoStock: Scene = async (page, shoot) => {
  await show(page, 'stock/stock:DEMO3');
  await shoot('stock', { rings: [button(page, 'Next stock'), button(page, /^Insights on/), button(page, 'Show or hide'), page.getByRole('group').first(), button(page, 'Ticker display'), button(page, 'Analyse'), page.getByText('Average price paid').locator('xpath=ancestor::section[1]'), button(page, 'My buys, sells and dividends')] });
  await show(page, 'trades/stock:DEMO4');
  await shoot('trades', { to: page.getByText('Profit on sales') });
  await show(page, 'watchlist');
  await shoot('watchlist');
};

const demoAssets: Scene = async (page, shoot) => {
  await show(page, 'asset/demo-asset-1');
  await shoot('asset');
};

const demoInsights: Scene = async (page, shoot) => {
  await show(page, 'insights');
  await page.locator('summary').first().click();
  await page.waitForTimeout(400);
  await shoot('insights');
  await show(page, 'trends');
  await page.locator('summary').first().click();
  await page.waitForTimeout(400);
  await shoot('trends');
  await show(page, 'insights-guide');
  await page.getByRole('textbox').fill('More on Bitcoin and chip makers. Skip interest rates. Keep it to five lines.');
  await shoot('insights-wishes', { to: button(page, /^Reset/) });
};

const demoCharts: Scene = async (page, shoot) => {
  await show(page, 'analyse/stock:DEMO3');
  await button(page, 'Options').click();
  await button(page, 'Bollinger Bands').click();
  await button(page, 'RSI').click();
  await button(page, 'Options').click();
  await page.waitForTimeout(700);
  await shoot('analyse');
  await show(page, 'ticker/crypto:BTC%2FUSD');
  await shoot('ticker', { to: page.getByRole('group').last() });
  await show(page, 'graph/value');
  await button(page, '1Y').click();
  await page.waitForTimeout(1200);
  await shoot('graph', { to: page.getByRole('group').last() });
};

const demoMoney: Scene = async (page, shoot) => {
  await show(page, 'cash');
  await shoot('cash');
  await show(page, 'cash-and-shares');
  await page.getByRole('slider').fill('-420');
  await page.waitForTimeout(400);
  await shoot('cash-and-shares');
  await show(page, 'money');
  await shoot('money', { to: page.getByText('Is worth') });
  await show(page, 'ig-check');
  await shoot('ig-check');
};

const realScreens: Scene = async (page, shoot) => {
  await page.waitForTimeout(300);
  await shoot('welcome');
  await button(page, /Do it later/).click();
  await show(page, 'settings');
  await shoot('settings', { to: button(page, /^Demo/) });
  await show(page, 'load-files');
  await shoot('load-files', { to: page.getByText(/^Choose them all at once/) });
  await show(page, 'cash');
  await page.getByLabel('New cash balance, $').fill('5,000');
  await button(page, 'Save').click();
  await show(page, 'home');
  await page.waitForTimeout(300);
  await shoot('undo', { from: button(page, 'Undo').locator('xpath=..') });
  await button(page, 'Dismiss').click();
  await shoot('top-line', {
    rings: [button(page, /^Version/), button(page, /^Back up/), button(page, 'Hide dollar amounts'), button(page, 'Help'), button(page, 'Settings')],
    to: page.locator('[class*="_statusBar_"]'),
    badges: 'below',
  });
  await show(page, 'backup');
  await button(page, /my own/i).click();
  await page.getByLabel('Your own passphrase').fill(PASSPHRASE);
  await page.locator('[name="password"]').fill(PASSPHRASE);
  await page.getByRole('checkbox').check();
  await page.locator('form button[type="submit"]').click();
  await page.waitForTimeout(500);
  await shoot('backup', { to: button(page, 'Back up to a file') });
};

const realSlip: Scene = async (page, shoot) => {
  await button(page, /Do it later/).click();
  await show(page, 'load-files');
  const buffer = await pictureOf(page.context().browser() as Browser, BUY);
  await page.locator('input[type=file]').setInputFiles({ name: 'shot.png', mimeType: 'image/png', buffer });
  await button(page, 'Process').click();
  await page.getByRole('heading', { name: /^Buy 100/ }).waitFor({ timeout: 60_000 });
  await page.waitForTimeout(500);
  await shoot('check-screenshot');
};

rmSync(FOLDER, { recursive: true, force: true });
mkdirSync(FOLDER, { recursive: true });
const server = await preview({ preview: { port: 4174, strictPort: true } });
const browser = await chromium.launch();
try {
  const address = 'http://localhost:4174/muz-portfolio/';
  const phone = (scene: Scene, isDemo: boolean) => run(browser, address, scene, PHONE, isDemo);
  await Promise.all([
    run(browser, address, demoTablet, TABLET, true),
    ...[demoHome, demoStock, demoAssets, demoInsights, demoCharts, demoMoney].map((scene) => phone(scene, true)),
    ...[realScreens, realSlip].map((scene) => phone(scene, false)),
  ]);
} finally {
  await browser.close();
  await server.close();
}
const sorted = Object.fromEntries(Object.entries(sizes).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(`${FOLDER}/sizes.json`, `${JSON.stringify(sorted, null, 2)}\n`);
const total = Object.keys(sorted).reduce((sum, name) => sum + readFileSync(`${FOLDER}/${name}.webp`).length, 0);
console.log(`Took ${Object.keys(sorted).length} pictures, ${Math.round(total / 1024)} KB in all.`);
