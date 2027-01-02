// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, assetsNow, exchangeDate, NOTHING_PLANNED, positionOf, splitId } from '../domain';
import { startApp, type AppServices } from '../services';
import { App } from './App';
import { CrashScreen } from './CrashScreen';
import type { PriceChartProps } from '../ui/PriceChart';
import { routeAddress, type Route } from './router';

/** The whole app in its demo, so every screen is drawn with real services and made-up data. */
vi.mock('../ui/PriceChart', () => ({
  default: ({ label, lines, reference, referenceName, formatChange, flowsFor }: PriceChartProps) => (
    <div role="img" aria-label={label} data-flows={flowsFor?.(1).map(({ detail }) => detail ?? '').join('; ')} data-change-at-start={formatChange?.(lines.flatMap(({ points }) => points).sort((a, b) => a.time - b.time)[0]?.price ?? 0)}>{reference !== null && `Line: ${referenceName}`}</div>
  ),
}));
vi.mock('../ui/AnalysisChart', () => ({ default: ({ label }: { label: string }) => <div role="img" aria-label={label} /> }));

let services: AppServices;

beforeAll(async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }));
  vi.stubGlobal('fetch', () => Promise.reject(new Error('Tests never use the network')));
  Element.prototype.scrollTo = () => undefined;
  Element.prototype.scrollIntoView = () => undefined;
  services = await startApp('0.0.0');
  // The demo's prices stand still, or one could move between reading the same figure on two screens.
  const timers = vi.spyOn(globalThis, 'setInterval').mockReturnValue(0 as unknown as ReturnType<typeof setInterval>);
  await services.enterDemo();
  timers.mockRestore();
});
beforeEach(() => {
  location.hash = '#/home';
});
afterEach(cleanup);

async function open(route: Route): Promise<void> {
  location.hash = routeAddress(route);
  await act(async () => { render(<CrashScreen><App services={services} /></CrashScreen>); });
}

describe('every screen opens', () => {
  const stock = 'stock:DEMO1';
  const coin = 'crypto:BTC/USD';
  const screens: [Route, RegExp][] = [
    [{ screen: 'home' }, /^Total assets$/],
    [{ screen: 'trade' }, /^Trade|Add a trade/],
    [{ screen: 'cash' }, /Worked out from your files/],
    [{ screen: 'money' }, /Money in and out/],
    [{ screen: 'add-movement' }, /Amount/],
    [{ screen: 'load-files' }, /Load files/],
    [{ screen: 'changes' }, /just as the broker gave it/],
    [{ screen: 'us-market' }, /Holidays and early closes/],
    [{ screen: 'indicators' }, /Add an indicator/],
    [{ screen: 'watchlist' }, /Add a price to follow/],
    [{ screen: 'backup' }, /Back up/],
    [{ screen: 'restore' }, /Restore/],
    [{ screen: 'settings' }, /Settings/],
    [{ screen: 'keys' }, /Price keys/],
    [{ screen: 'help' }, /Your profit figures/],
    [{ screen: 'drive' }, /Google Drive/],
    [{ screen: 'statement-inbox' }, /Statement inbox/],
    [{ screen: 'loaded-statements' }, /Statements loaded/],
    [{ screen: 'insights' }, /Biggest moves/],
    [{ screen: 'trends' }, /The big picture/],
    [{ screen: 'risk' }, /^Prices as of .*\d/],
    [{ screen: 'insights-setup' }, /Set up Insights/],
    [{ screen: 'insights-guide' }, /what you want to read/],
    [{ screen: 'ig-check' }, /IG check/],
    [{ screen: 'cash-and-shares' }, /By your cash rules/],
    [{ screen: 'stock', id: stock }, /Ticker display/],
    [{ screen: 'stock', id: coin }, /^In \$/],
    [{ screen: 'analyse', id: stock }, /Close/],
    [{ screen: 'ticker', id: coin }, /Minimise/],
    [{ screen: 'trades', id: stock }, /DEMO1 transactions/],
    [{ screen: 'stock-insights', id: stock }, /DEMO1 Insights/],
    [{ screen: 'typed-price', id: stock }, /Price of DEMO1/],
    [{ screen: 'add-split', id: stock }, /First day at the new price/],
    [{ screen: 'split', id: 'gone' }, /isn’t here any more/],
    [{ screen: 'graph', id: 'value' }, /Portfolio value/],
    [{ screen: 'graph', id: 'profit' }, /Profit and loss/],
    [{ screen: 'graph', id: 'cash' }, /^Cash$/],
    [{ screen: 'graph', id: 'assets' }, /in valuations/],
    [{ screen: 'graph', id: 'total' }, /Your portfolio and your other assets/],
    [{ screen: 'assets' }, /What you own besides your portfolio/],
    [{ screen: 'add-asset' }, /What it’s worth/],
    [{ screen: 'asset', id: 'demo-asset-1' }, /Dealer’s offer/],
    [{ screen: 'edit-asset', id: 'demo-asset-1' }, /Its valuations stay as they are/],
    [{ screen: 'add-valuation', id: 'demo-asset-1' }, /An older date is fine/],
    [{ screen: 'edit-valuation', id: 'demo-valuation-1' }, /Edit valuation/],
    [{ screen: 'edit-valuation', id: 'gone' }, /isn’t here any more/],
    [{ screen: 'stock', id: 'stock:GONE' }, /isn’t here any more/],
  ];
  it.each(screens)('%o', async (route, text) => {
    await open(route);
    expect((await screen.findAllByText(text)).length).toBeGreaterThan(0);
    expect(screen.queryByText('Something went wrong')).toBeNull();
  });
});

it('plans which shares to sell or buy as the slider moves, and changes nothing', async () => {
  const user = userEvent.setup();
  const store = services.workspace.get().portfolio;
  const before = store.get().portfolio;
  await open({ screen: 'cash-and-shares' });
  const slider = screen.getByRole('slider', { name: 'Sell or buy' });
  expect(slider.getAttribute('aria-valuetext')).toBe('Nothing');
  fireEvent.change(slider, { target: { value: '-600' } });
  expect(screen.getByText('Shares to sell')).toBeTruthy();
  expect(slider.getAttribute('aria-valuetext')).toMatch(/^Sell \$/);
  expect(screen.getAllByText(/^RSI \d+/).length).toBeGreaterThan(0);
  // The far right spends the cash and no more.
  fireEvent.change(slider, { target: { value: '2000' } });
  expect(slider.getAttribute('aria-valuetext')).toBe('Buy $2,500');
  expect(screen.getByRole('button', { name: /^Buy \$500 more/ }).hasAttribute('disabled')).toBe(true);
  await user.click(screen.getByRole('button', { name: /^Sell \$500 more/ }));
  expect(slider.getAttribute('aria-valuetext')).toBe('Buy $2,000');
  expect(store.get().portfolio).toBe(before);
});

it('takes a typed amount exactly, and still has it on coming back', async () => {
  const user = userEvent.setup();
  const { plannedAmount } = services.workspace.get();
  const sliderSays = () => screen.getByRole('slider').getAttribute('aria-valuetext');
  act(() => plannedAmount.change(NOTHING_PLANNED));
  await open({ screen: 'cash-and-shares' });
  await user.click(screen.getByRole('button', { name: /^Type the amount/ }));
  // The sign is what happens to the cash, so a minus buys and a plus sells.
  await user.type(screen.getByLabelText('Raise from shares, $'), '-');
  await user.type(screen.getByLabelText('Spend on shares, $'), '9,000');
  await user.click(screen.getByRole('button', { name: 'Use this amount' }));
  expect(sliderSays()).toBe('Buy $2,500');
  expect(screen.getByText('You chose $9,000, but there’s only $2,500 of cash to spend now.')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: /^Type the amount/ }));
  await user.clear(screen.getByLabelText('Spend on shares, $'));
  await user.type(screen.getByLabelText('Spend on shares, $'), '+');
  await user.type(screen.getByLabelText('Raise from shares, $'), '40');
  await user.click(screen.getByRole('button', { name: 'Use this amount' }));
  expect(screen.getByText(/^Enter \$500 or more/)).toBeTruthy();
  await user.clear(screen.getByLabelText('Raise from shares, $'));
  await user.type(screen.getByLabelText('Raise from shares, $'), '7,340{Enter}');
  expect(sliderSays()).toBe('Sell $7,340');
  expect(screen.getByText('Kept for next time.')).toBeTruthy();
  cleanup();
  await open({ screen: 'cash-and-shares' });
  expect(sliderSays()).toBe('Sell $7,340');
  expect(screen.getByText('Shares to sell')).toBeTruthy();
  expect(screen.getByText(/^Your amount from last time/)).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Back to $0' }));
  expect(plannedAmount.get().amount).toBe(0);
});

it('asks for the user’s cash rules, and keeps them', async () => {
  const user = userEvent.setup();
  const { choices } = services.workspace.get();
  const before = choices.get().cashGoals;
  act(() => choices.change({ cashGoals: null }));
  await open({ screen: 'cash-and-shares' });
  expect(screen.queryByText('By your cash rules')).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Set my cash rules' }));
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(screen.getByText('Enter a figure from 0 to 100.')).toBeTruthy();
  await user.type(screen.getByLabelText('Cash I like to hold, % of shares and cash'), '30');
  await user.type(screen.getByLabelText('What I take out each month, $'), '1,000');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(choices.get().cashGoals).toEqual({ percent: 30, monthlyOut: 1000, months: 6 });
  await user.click(screen.getByRole('button', { name: 'Change my cash rules' }));
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  // The demo's $2,500 is well under six months of that.
  expect(screen.getByText(/^Sell/, { selector: 'div' })).toBeTruthy();
  act(() => choices.change({ cashGoals: before }));
});

it('opens a stock no longer held from Home, with how it turned out', async () => {
  const user = userEvent.setup();
  await open({ screen: 'home' });
  await user.click(screen.getByText('No longer held (1)'));
  await user.click(screen.getByRole('button', { name: /^DEMO18/ }));
  cleanup();
  await open({ screen: 'stock', id: 'stock:DEMO18' });
  for (const text of ['Paid', 'Sold for', 'Last sold', 'Final profit']) expect(screen.getByText(text)).toBeTruthy();
  for (const name of ['My buys, sells and dividends', 'Analyse', 'Ticker display']) expect(screen.getByRole('button', { name })).toBeTruthy();
});

it('gives a partly sold stock the same total profit as its row on Home', async () => {
  const user = userEvent.setup();
  const portfolio = services.workspace.get().portfolio.get().portfolio;
  const sold = portfolio.trades.find(({ side, instrumentId }) => side === 'sell' && positionOf(portfolio, instrumentId).units > 0);
  const instrument = sold && portfolio.instruments[sold.instrumentId];
  if (!instrument) throw new Error('The demo needs a stock that was partly sold');
  await open({ screen: 'home' });
  await user.click(screen.getByRole('button', { name: 'ALL' }));
  const onHome = screen.getByRole('button', { name: new RegExp(`^${instrument.symbol}\\D`) }).lastElementChild?.textContent ?? '';
  cleanup();
  await open({ screen: 'stock', id: instrument.id });
  const [percent = ''] = /^[^%]+%/.exec(onHome) ?? [];
  const line = () => screen.getByRole('button', { name: /^Total profit/ });
  expect(line().textContent).toBe(`Total profit${onHome.slice(percent.length)} (${percent})`);
  expect(screen.queryByText('Sold', { selector: 'dt' })).toBeNull();
  await user.click(line());
  cleanup();
  await open({ screen: 'stock', id: instrument.id });
  const cents = (text: string) => Math.round(Number((/[+−]?\$[\d,.]+/.exec(text)?.[0] ?? '').replace('−', '-').replace(/[$,+]/g, '')) * 100);
  const part = (name: string) => cents(screen.getByText(name, { selector: 'dt' }).nextElementSibling?.textContent ?? '');
  expect(part('Sold')).not.toBe(0);
  expect(Math.abs(part('Still held') + part('Sold') + part('Dividends') - cents(line().textContent))).toBeLessThanOrEqual(1);
  expect(Math.abs(part('Price') + part('Exchange rate and fees') - part('Still held'))).toBeLessThanOrEqual(1);
  // Nothing sold, so no such line.
  cleanup();
  await open({ screen: 'stock', id: 'stock:DEMO1' });
  expect(screen.queryByText('Sold', { selector: 'dt' })).toBeNull();
  await user.click(line());
  expect(screen.queryByText('Still held')).toBeNull();
});

it('folds the profit split away, and remembers when it is opened', async () => {
  const user = userEvent.setup();
  await open({ screen: 'home' });
  expect(screen.queryByText('Still held')).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Profit so far' }));
  cleanup();
  await open({ screen: 'home' });
  const rows = [...screen.getByText('Still held').closest('button')?.querySelectorAll('span') ?? []].map((row) => [row.querySelector('small')?.textContent, Math.round(Number((row.querySelector('b')?.textContent ?? '').replace('−', '-').replace(/[$,+]/g, '')) * 100)] as const);
  expect(rows.map(([name]) => name)).toEqual(['Sold', 'Still held', 'Dividends', 'Total profit']);
  const total = rows.at(-1)?.[1] ?? 0;
  // To the cent, give or take the rounding of each part.
  expect(Math.abs(rows.slice(0, -1).reduce((sum, [, cents]) => sum + cents, 0) - total)).toBeLessThanOrEqual(2);
  await user.click(screen.getByRole('button', { name: 'ALL' }));
  const onCard = [...document.querySelectorAll('[data-direction] span')].map((each) => each.textContent ?? '').find((text) => /^[+−]\$/.test(text)) ?? '';
  expect(Math.abs(Number(onCard.replace('−', '-').replace(/[$,+]/g, '')) * 100 - total)).toBeLessThanOrEqual(51);
});

it('swaps the value and the price of each share, and remembers it', async () => {
  const user = userEvent.setup();
  const lines = () => { const row = screen.getByRole('button', { name: /^DEMO2\D/ }); return [...row.querySelectorAll('b, small')].map((line) => line.textContent); };
  await open({ screen: 'home' });
  expect(lines()[2]).toMatch(/^\$/);
  expect(lines()[3]).toMatch(/^US\$[\d.,]+, /);
  await user.click(screen.getByRole('button', { name: 'Price' }));
  cleanup();
  await open({ screen: 'home' });
  expect(lines()[2]).toMatch(/^US\$/);
  expect(lines()[3]).toMatch(/^\$[\d.,]+, /);
  await user.click(screen.getByRole('button', { name: 'Value' }));
  expect(lines()[2]).toMatch(/^\$/);
});

it('shows the profit on only what is still held, whatever the range, and remembers it', async () => {
  const user = userEvent.setup();
  const made = () => screen.getByRole('button', { name: /^DEMO4\D/ }).lastElementChild?.textContent ?? '';
  await open({ screen: 'home' });
  await user.click(screen.getByRole('button', { name: 'ALL' }));
  const all = made();
  await user.click(screen.getByRole('button', { name: 'Held' }));
  cleanup();
  await open({ screen: 'home' });
  const held = made();
  expect(held).not.toBe(all);
  await user.click(screen.getByRole('button', { name: '1D' }));
  expect(made()).toBe(held);
  expect(screen.getByText('Profit on units still held, against your average price')).toBeTruthy();
  cleanup();
  await open({ screen: 'stock', id: 'stock:DEMO4' });
  await user.click(screen.getByRole('button', { name: /^Total profit/ }));
  const dollars = Number((screen.getByText('Still held', { selector: 'dt' }).nextElementSibling?.textContent ?? '').replace(/[$,+]/g, ''));
  expect(held).toMatch(new RegExp(`\\$${Math.round(dollars)}$`));
  await user.click(screen.getByRole('button', { name: /^Total profit/ }));
  cleanup();
  await open({ screen: 'home' });
  await user.click(screen.getByRole('button', { name: 'Value' }));
  expect(made()).not.toBe(held);
});

it('puts the shares in order of value, profit or ticker, and remembers it', async () => {
  const user = userEvent.setup();
  const tickers = () => screen.getAllByRole('button', { name: /^DEMO\d+\D/ }).map((row) => row.querySelector('b')?.textContent).slice(0, 15);
  const button = () => screen.getByRole('button', { name: /^Order:/ });
  await open({ screen: 'home' });
  const byValue = tickers();
  await user.click(button());
  expect(button().textContent).toBe(`Profit ${services.range.get()}`);
  expect(tickers()).not.toEqual(byValue);
  await user.click(button());
  cleanup();
  await open({ screen: 'home' });
  expect(button().textContent).toBe('A to Z');
  expect(tickers()).toEqual(Array.from({ length: 15 }, (_, index) => `DEMO${index + 1}`));
  await user.click(button());
  expect(tickers()).toEqual(byValue);
});

it('folds a list on Home away, and remembers it', async () => {
  const user = userEvent.setup();
  await open({ screen: 'home' });
  expect(screen.getByRole('button', { name: /^Order:/ })).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Shares' }));
  await user.click(screen.getByRole('button', { name: 'Watching' }));
  cleanup();
  await open({ screen: 'home' });
  expect(screen.queryByRole('button', { name: /^Order:/ })).toBeNull();
  expect(screen.queryByRole('button', { name: /^DEMO3/ })).toBeNull();
  await user.click(screen.getByRole('button', { name: /^Shares \(15\)/ }));
  await user.click(screen.getByRole('button', { name: /^Watching \(/ }));
  expect(screen.getByRole('button', { name: /^DEMO3/ })).toBeTruthy();
});

it('adds an asset with its first value, asks about a slip, and keeps it all out of the portfolio and its profit', async () => {
  const user = userEvent.setup();
  const store = services.workspace.get().portfolio;
  const assets = () => assetsNow(store.get().portfolio);
  const before = assets();
  await open({ screen: 'home' });
  await user.click(screen.getByRole('button', { name: 'Edit assets' }));
  await user.click(screen.getByRole('button', { name: 'Add an asset' }));
  await user.type(screen.getByLabelText('What it’s worth, $'), '2,000');
  await user.click(screen.getByRole('button', { name: 'Add asset' }));
  expect(screen.getByText('Give it a name, such as Car.')).toBeTruthy();
  await user.type(screen.getByLabelText('Name'), 'bike');
  await user.click(screen.getByRole('button', { name: 'Add asset' }));
  expect(await screen.findByText(/already have an asset called bike/)).toBeTruthy();
  await user.clear(screen.getByLabelText('Name'));
  await user.type(screen.getByLabelText('Name'), 'Boat');
  await user.click(screen.getByRole('button', { name: 'Add asset' }));
  expect(await screen.findByRole('heading', { name: 'Boat' })).toBeTruthy();
  expect(screen.getByText('Add another valuation to see a graph.')).toBeTruthy();
  expect(assets()).toBe(before + 2_000);

  await user.click(screen.getByRole('button', { name: 'Add valuation' }));
  await user.type(screen.getByLabelText('What it’s worth, $'), '21000');
  await user.type(screen.getByLabelText(/^Comment/), 'Demo guess');
  await user.click(screen.getByRole('button', { name: 'Add valuation' }));
  expect(screen.getByText('Is $21,000 right?')).toBeTruthy();
  expect(assets()).toBe(before + 2_000);
  await user.clear(screen.getByLabelText('What it’s worth, $'));
  await user.type(screen.getByLabelText('What it’s worth, $'), '2100');
  await user.click(screen.getByRole('button', { name: 'Add valuation' }));
  await vi.waitFor(() => expect(assets()).toBe(before + 2_100));
  await store.undo(2);
  expect(assets()).toBe(before);
});

it('opens the graphs of the portfolio, the assets and both, and those of profit and cash from their own places', async () => {
  const user = userEvent.setup();
  await open({ screen: 'home' });
  await user.click(screen.getByRole('button', { name: 'Graph' }));
  for (const [name, title] of [['Assets', 'Assets'], ['Total', 'Total assets'], ['Portfolio', 'Portfolio value']] as const) {
    await user.click(screen.getByRole('button', { name }));
    expect(await screen.findByRole('heading', { name: title })).toBeTruthy();
  }
  cleanup();
  await open({ screen: 'graph', id: 'cash' });
  expect(screen.queryByRole('group', { name: 'Graph' })).toBeNull();
});

it('has a way back on every screen but Home', async () => {
  for (const name of ['trade', 'cash', 'money', 'add-movement', 'load-files', 'watchlist', 'us-market', 'indicators', 'backup', 'restore', 'settings', 'keys', 'help', 'drive', 'statement-inbox', 'loaded-statements', 'assistant-summary', 'insights', 'trends', 'risk', 'insights-setup', 'insights-guide', 'ig-check', 'changes', 'assets', 'add-asset'] as const) {
    await open({ screen: name });
    expect(screen.getByRole('button', { name: 'Back' }), name).toBeTruthy();
    cleanup();
  }
  await open({ screen: 'stock', id: 'stock:GONE' });
  expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy();
});

it('adds a reverse split after showing what it does, lists it, and takes it out again', async () => {
  const user = userEvent.setup();
  const units = () => positionOf(services.workspace.get().portfolio.get().portfolio, 'stock:DEMO1').units;
  const before = units();
  await open({ screen: 'add-split', id: 'stock:DEMO1' });
  await user.type(screen.getByLabelText('New units'), '1');
  await user.clear(screen.getByLabelText('For every old'));
  await user.type(screen.getByLabelText('For every old'), '8');
  const date = addDays(exchangeDate(Date.now()), -100);
  fireEvent.change(screen.getByLabelText(/First day at the new price/), { target: { value: date } });
  expect(screen.getByText(`${before} → ${before / 8}`)).toBeTruthy();
  expect(screen.getByText(/add a sale of 0\.\d+ units/)).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Save split' }));
  expect(units()).toBe(before / 8);
  cleanup();
  await open({ screen: 'trades', id: 'stock:DEMO1' });
  await user.click(screen.getByRole('button', { name: /1-for-8 reverse split/ }));
  cleanup();
  await vi.waitFor(() => expect(services.workspace.get().market.view.historyOf('stock:DEMO1')).not.toBeNull());
  await open({ screen: 'home' });
  await user.click(screen.getByRole('button', { name: /DEMO1: your split doesn’t fit the prices/ }));
  expect(location.hash).toContain('split/');
  cleanup();
  await open({ screen: 'split', id: splitId('stock:DEMO1', date) });
  expect(screen.getByText(/With it, they don’t/)).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Delete this split' }));
  await user.click(screen.getByRole('button', { name: 'Delete' }));
  expect(units()).toBe(before);
});

it('asks about a sale and new buy that look like a split, and counts them once when it is one', async () => {
  const user = userEvent.setup();
  const store = services.workspace.get().portfolio;
  const id = 'stock:DEMO1';
  const held = positionOf(store.get().portfolio, id);
  const date = addDays(exchangeDate(Date.now()), -3);
  const row = { instrumentId: id, priceEach: null, totalHome: held.costHome + 100, date, reference: null, source: 'file' as const, enteredAt: 1 };
  await store.edit((data) => ({ ...data, trades: [...data.trades, { ...row, id: 'out', side: 'sell', units: held.units }, { ...row, id: 'in', side: 'buy', units: held.units * 10 }] }));
  await open({ screen: 'home' });
  await user.click(screen.getByRole('button', { name: /DEMO1: 10-for-1 split\? Check it/ }));
  cleanup();
  await open({ screen: 'add-split', id });
  expect(screen.getByText(/how a broker records a 10-for-1 split/)).toBeTruthy();
  expect(screen.getByLabelText<HTMLInputElement>(/First day at the new price/).value).toBe(date);
  await user.click(screen.getByRole('button', { name: 'Save split' }));
  const now = positionOf(store.get().portfolio, id);
  expect(now.units).toBeCloseTo(held.units * 10, 6);
  expect([now.costHome, now.salesProfit]).toEqual([held.costHome, held.salesProfit]);
  cleanup();
  await open({ screen: 'trades', id });
  expect(screen.getByText(/with your broker’s sale and new buy/)).toBeTruthy();
  cleanup();
  await open({ screen: 'split', id: splitId(id, date) });
  expect(screen.getByText('How your broker recorded it')).toBeTruthy();
  await store.undo();
  await store.undo();
});

it('asks on Home about a split that the old prices point to, until told it never happened', async () => {
  const user = userEvent.setup();
  const { portfolio: store, market } = services.workspace.get();
  const id = 'stock:DEMO2';
  await vi.waitFor(() => expect(market.view.historyOf(id)).not.toBeNull());
  await store.edit((data) => ({ ...data, trades: data.trades.map((trade) => (trade.instrumentId === id ? { ...trade, priceEach: (trade.priceEach ?? 0) * 10 } : trade)) }));
  await open({ screen: 'home' });
  await user.click(screen.getByRole('button', { name: /DEMO2: 10-for-1 split\? Check it/ }));
  cleanup();
  await open({ screen: 'add-split', id });
  expect(screen.getByLabelText<HTMLInputElement>('New units').value).toBe('10');
  await user.click(screen.getByRole('button', { name: /It didn’t split/ }));
  cleanup();
  await open({ screen: 'home' });
  expect(screen.queryByText(/Check it/)).toBeNull();
  await store.undo();
});

describe('Home', () => {
  it('opens the US market’s hours and key dates from its dropdown', async () => {
    await open({ screen: 'home' });
    expect(screen.queryByRole('button', { name: /^Holidays/ })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /^US (Open|Closed|Early)/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Holidays and key dates' }));
    expect(await screen.findByText('Made-up interest rate decision')).toBeTruthy();
    expect(screen.getByText('Main session')).toBeTruthy();
  });

  it('hides every amount with one tap, and shows them again', async () => {
    const user = userEvent.setup();
    /** The watchlist's prices are public, so they always show. */
    const own = () => document.body.textContent.split('Watching')[0];
    await open({ screen: 'home' });
    expect(own()).toMatch(/(?<!US)\$\d/);
    await user.click(screen.getByRole('button', { name: /hide/i }));
    expect(own()).not.toMatch(/(?<!US)\$\d/);
    await user.click(screen.getByRole('button', { name: /show/i }));
    expect(own()).toMatch(/(?<!US)\$\d/);
  });

  it('follows the range that was tapped', async () => {
    await open({ screen: 'home' });
    await userEvent.click(screen.getByRole('button', { name: '1M' }));
    expect(services.range.get()).toBe('1M');
    expect(screen.getByText(/^past month/).textContent).toBe('past month, not today');
    await userEvent.click(screen.getByRole('button', { name: '1D' }));
    expect(screen.queryByText(/not today/)).toBeNull();
    // The demo's prices are from the last day stocks traded, which depends on when this runs.
    expect(screen.getByText(/^today$|^\w+ \w+ \w+ \(US\)$/)).toBeTruthy();
  });
});

it('puts the user’s own cash figure over the one from the files, and goes back', async () => {
  const user = userEvent.setup();
  await open({ screen: 'cash' });
  const own = screen.getByRole<HTMLInputElement>('checkbox', { name: /Use my own figure/ });
  expect(own.checked).toBe(false);
  await user.click(own);
  await user.type(screen.getByLabelText('Cash now, $'), '1234.5');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect((await screen.findAllByText('$1,234.50')).length).toBeGreaterThan(0);
  expect(screen.getByText('Out by')).toBeTruthy();
  await user.click(own);
  await screen.findByText('Worked out from your files');
  expect(screen.queryAllByText('$1,234.50')).toHaveLength(0);
});

it('opens Help from Home, and the terms over it without leaving the app', async () => {
  const user = userEvent.setup();
  await open({ screen: 'home' });
  await user.click(screen.getByRole('button', { name: 'Help' }));
  expect(await screen.findByRole('heading', { name: 'Why you’ll like it' })).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Terms' }));
  expect(screen.getByRole('alertdialog', { name: 'Terms of use' })).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Close' }));
  expect(screen.queryByRole('alertdialog')).toBeNull();
});

it('offers a way out when a screen breaks', async () => {
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const Broken = () => { throw new Error('Demo fault'); };
  render(<CrashScreen><Broken /></CrashScreen>);
  expect(screen.getByRole('button', { name: 'Go to Home' })).toBeTruthy();
  expect(screen.getByText(/Your saved data hasn’t been changed/)).toBeTruthy();
  expect(screen.getByText(/Demo fault/)).toBeTruthy();
  quiet.mockRestore();
});

it('warns when a setting couldn’t be saved', async () => {
  await open({ screen: 'home' });
  const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => { throw new DOMException('Full', 'QuotaExceededError'); });
  await userEvent.click(screen.getByRole('button', { name: 'Price' }));
  expect(await screen.findByRole('alertdialog', { name: 'That setting wasn’t saved' })).toBeTruthy();
  put.mockRestore();
  await userEvent.click(screen.getByRole('button', { name: 'OK' }));
  expect(screen.queryByRole('alertdialog')).toBeNull();
});

it('follows a stock in A$ as well, for watching only', async () => {
  const user = userEvent.setup();
  await open({ screen: 'watchlist' });
  await user.type(screen.getByLabelText(/Name or ticker/), 'DEMO2');
  await user.click(await screen.findByRole('button', { name: /US stock in A\$/ }));
  cleanup();
  await open({ screen: 'stock', id: 'stock:DEMO2/AUD' });
  expect(document.body.textContent).toContain(', in A$');
  expect(screen.queryByRole('button', { name: /add a trade/i })).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Remove from watchlist' }));
  cleanup();
  await open({ screen: 'trade' });
  await user.type(screen.getByLabelText(/^Stock/), 'DEMO2');
  expect(screen.queryByRole('button', { name: /in A?\$/ })).toBeNull();
});

it('tells apart the two versions of a coin, and no longer offers C$', async () => {
  const user = userEvent.setup();
  await open({ screen: 'watchlist' });
  const box = screen.getByLabelText(/Name or ticker/);
  await user.type(box, 'ethereum');
  expect(await screen.findByRole('button', { name: /ETH, in US\$/ })).toBeTruthy();
  expect(screen.getByRole('button', { name: /ETH, in A\$/ })).toBeTruthy();
  await user.clear(box);
  await user.type(box, 'AUD/');
  expect(await screen.findByRole('button', { name: /^AUD\/USD\s?Exchange rate/ })).toBeTruthy();
  expect(screen.queryByRole('button', { name: /AUD\/CAD/ })).toBeNull();
  await user.clear(box);
  await user.type(box, 'DEMZ');
  expect(await screen.findByRole('button', { name: 'A$' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'C$' })).toBeNull();
});

it('keeps a period for each ticker, apart from the shared range', async () => {
  const user = userEvent.setup();
  const range = services.range.get();
  await open({ screen: 'ticker', id: 'crypto:BTC/USD' });
  await user.click(screen.getByRole('button', { name: '1H' }));
  expect(await screen.findByText(/past hour/)).toBeTruthy();
  expect(services.range.get()).toBe(range);
  cleanup();
  await open({ screen: 'ticker', id: 'stock:DEMO1' });
  expect(screen.getByRole('button', { name: '1D' }).getAttribute('aria-pressed')).toBe('true');
  cleanup();
  await open({ screen: 'ticker', id: 'crypto:BTC/USD' });
  expect(screen.getByRole('button', { name: '1H' }).getAttribute('aria-pressed')).toBe('true');
});

it('has the same switches on the ticker display as on other charts, and never shows what was paid', async () => {
  const user = userEvent.setup();
  await open({ screen: 'ticker', id: 'stock:DEMO1' });
  await user.click(screen.getByRole('button', { name: '1W' }));
  expect(await screen.findByText('Line: Start')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Show or hide' }));
  for (const name of ['Volume', 'High and low', 'Time lines']) expect(screen.getByRole('button', { name })).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Dashed line' }));
  expect(screen.queryByText(/^Line:/)).toBeNull();
  expect(services.chartOptions.get().reference).toBe(false);
  await user.click(screen.getByRole('button', { name: 'Reset' }));
  expect(await screen.findByText('Line: Start')).toBeTruthy();
});

it('marks each dividend on a stock’s graph, for stocks no longer held too, until switched off', async () => {
  const user = userEvent.setup();
  const marks = async () => (await screen.findByRole('img', { name: /^Price chart of/ })).getAttribute('data-flows');
  await open({ screen: 'stock', id: 'stock:DEMO4' });
  await user.click(screen.getByRole('button', { name: '1Y' }));
  expect(await marks()).toMatch(/^Dividend \+\$24\.00, .+; Dividend \+\$26\.50, .+; Dividend \+\$28\.00, /);
  await user.click(screen.getByRole('button', { name: '1M' }));
  expect(await marks()).toMatch(/^Dividend \+\$28\.00, [^;]+$/);
  // Only the day is known, so a graph within one day has no place for it.
  await user.click(screen.getByRole('button', { name: '1D' }));
  expect(await marks()).toBeNull();
  await user.click(screen.getByRole('button', { name: '1Y' }));
  await user.click(screen.getByRole('button', { name: 'Show or hide' }));
  await user.click(screen.getByRole('button', { name: 'Dividends' }));
  expect(await marks()).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Dividends' }));
  expect(await marks()).toContain('Dividend');
  cleanup();
  await open({ screen: 'stock', id: 'stock:DEMO18' });
  expect(await marks()).toMatch(/^Dividend \+\$14\.00, [^;]+$/);
  cleanup();
  await open({ screen: 'stock', id: 'stock:DEMO2' });
  await user.click(screen.getByRole('button', { name: 'Show or hide' }));
  expect(screen.queryByRole('button', { name: 'Dividends' })).toBeNull();
  await user.click(screen.getByRole('button', { name: '1D' }));
});

it('lists dividends among the buys and sells, and shows only the kinds switched on', async () => {
  const user = userEvent.setup();
  const rows = () => screen.queryAllByRole('button', { name: /^(Buy|Sell|Dividend)(?!s)/ }).map(({ textContent }) => /^(Buy|Sell|Dividend)/.exec(textContent)?.[0]);
  const press = (name: string) => user.click(screen.getByRole('button', { name }));
  await open({ screen: 'trades', id: 'stock:DEMO4' });
  // Newest first: sold 15 days ago, paid 20 and 110, bought 165, paid 200, bought 300.
  expect(rows()).toEqual(['Sell', 'Dividend', 'Dividend', 'Buy', 'Dividend', 'Buy']);
  await press('Buys');
  expect(rows()).toEqual(['Sell', 'Dividend', 'Dividend', 'Dividend']);
  cleanup();
  await open({ screen: 'trades', id: 'stock:DEMO18' });
  expect(rows()).toEqual(['Sell', 'Dividend']);
  await press('Sells');
  await press('Dividends');
  expect(screen.getByText(/Nothing to show/)).toBeTruthy();
  // Nothing may be chosen for deleting while out of sight.
  await press('Select several to delete');
  expect(rows()).toEqual(['Sell', 'Dividend', 'Buy']);
  await press('Cancel');
  for (const name of ['Buys', 'Sells', 'Dividends']) await press(name);
  expect(rows()).toEqual(['Sell', 'Dividend', 'Buy']);
});

it('measures the change on a stock’s graph from its first point, and leaves it off the portfolio’s', async () => {
  const user = userEvent.setup();
  await open({ screen: 'stock', id: 'stock:DEMO1' });
  for (const range of ['1D', '1Y']) {
    await user.click(screen.getByRole('button', { name: range }));
    expect((await screen.findByRole('img', { name: /^Price chart of/ })).getAttribute('data-change-at-start')).toBe('0.0%');
  }
  cleanup();
  await open({ screen: 'graph', id: 'value' });
  expect((await screen.findByRole('img', { name: /over time$/ })).getAttribute('data-change-at-start')).toBeNull();
});

it('adds an indicator, shows it on Home as a level, and removes it', async () => {
  const user = userEvent.setup();
  await open({ screen: 'indicators' });
  await user.type(screen.getByLabelText('Name or symbol'), '^vix');
  await user.click(screen.getByRole('button', { name: /VIX volatility index/ }));
  await user.type(screen.getByLabelText('Name or symbol'), '^demo9');
  expect(screen.getByRole('button', { name: /Add \^DEMO9/ })).toBeTruthy();
  cleanup();
  await open({ screen: 'home' });
  const row = await screen.findByRole('button', { name: /^VIX volatility index/ });
  expect(row.textContent).not.toContain('$');
  await user.click(row);
  expect(screen.queryByRole('button', { name: /Type a price/ })).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Remove from indicators' }));
  cleanup();
  await open({ screen: 'home' });
  expect(screen.queryByRole('button', { name: /^VIX volatility index/ })).toBeNull();
  cleanup();
  await open({ screen: 'trade' });
  await user.type(screen.getByLabelText(/^Stock/), 'Demo 500');
  expect(screen.queryByRole('button', { name: /Demo 500 index/ })).toBeNull();
});

it('gives the same gain on Home and on the portfolio graph, over every range', async () => {
  for (const range of ['1D', '5D', '1M', '6M', 'YTD', '1Y', '5Y', 'ALL'] as const) {
    act(() => { services.setRange(range); });
    await open({ screen: 'home' });
    const onHome = document.querySelector('[data-direction] span')?.textContent ?? 'none';
    cleanup();
    await open({ screen: 'graph', id: 'value' });
    await screen.findByRole('img', { name: 'Portfolio value over time' }).catch(() => undefined);
    expect(onHome).toMatch(/\d/);
    expect(screen.getByText(/ (made|lost) /).textContent, range).toContain(onHome);
    cleanup();
  }
  act(() => { services.setRange('1D'); });
});

describe('a stock’s own screen and Analyse', () => {
  const percentAndPeriod = /([+−]?[\d,.]+%)\)? (.+)$/;
  const moveOn = async (route: Route, range: string) => {
    await open(route);
    fireEvent.click(screen.getByRole('button', { name: range }));
    const words = await waitFor(() => {
      const found = [...document.querySelectorAll('[class*=_up_], [class*=_down_], [class*=_flat_]')].map(({ textContent }) => percentAndPeriod.exec(textContent ?? '')).find((match) => match !== null);
      if (!found) throw new Error('No change shown');
      return found.slice(1).join(' ');
    });
    cleanup();
    return words;
  };
  // Held, partly sold, sold completely, and only watched.
  it.each(['DEMO1', 'DEMO4', 'DEMO18', 'DEMO16'])('agree on every range for %s', async (symbol) => {
    const id = `stock:${symbol}`;
    for (const range of ['1M', '6M', 'YTD', '1Y', '5Y', 'ALL']) {
      const own = await moveOn({ screen: 'stock', id }, range);
      expect(own, range).toMatch(range === 'ALL' ? /% since .*\d{4}/ : /% (past|this)/);
      expect(await moveOn({ screen: 'analyse', id }, range), range).toBe(own);
    }
  });
  it('say when the prices begin, for a share younger than the range', async () => {
    const id = 'stock:DEMO18';
    const { history: series } = services.workspace.get().market;
    const whole = series.get(id);
    if (!whole) throw new Error('No prices');
    act(() => series.set(id, { ...whole, closes: whole.closes.slice(-300) }));
    const since = await moveOn({ screen: 'stock', id }, 'ALL');
    expect(since).toMatch(/% since .*\d{4}/);
    for (const range of ['5Y', 'ALL']) for (const name of ['stock', 'analyse'] as const) expect(await moveOn({ screen: name, id }, range), `${name} ${range}`).toBe(since);
    act(() => series.set(id, whole));
  });
});
