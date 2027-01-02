// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, expect, it, vi } from 'vitest';
import { createInstrument, openInsightsRow, toInsightsRow, toTrendsRow } from '../../domain';
import { startApp, type AppServices, type DriveState } from '../../services';
import { createInsightsFeed } from '../../services/insightsFeed';
import { createStore } from '../../services/store';
import { createMemorySettings } from '../../storage';
import { App } from '../App';
import { isBehind, quietSince } from './insightsText';

/** What the scripts print for the sheet, as made-up figures. */
const example = JSON.stringify({
  written: '2026-01-30T21:20:00Z', market: 'closed', holdingsAsOf: '2026-01-30T09:05:00Z',
  shares: { change: -120, percent: -0.8 }, summary: 'One or two plain sentences on how I went and why.',
  markets: [{ name: 'S&P 500', text: '−0.3%' }, { name: 'Nasdaq', text: '−0.6%' }, { name: 'Bitcoin', text: 'about US$50,000' }],
  movers: [
    { symbol: 'DEMO1', percent: -4.5, change: -90, reason: 'A few words', more: 'Two or three sentences.', profit: { amount: 300, percent: 18.6 }, link: { title: 'Who published it', url: 'https://www.example.com/story' } },
    { symbol: 'DEMO3', percent: 6.2, change: null, reason: 'A few words', more: 'Two or three sentences.', profit: null, link: null },
  ],
  others: [{ symbol: 'DEMO2', percent: -0.4, change: -30 }], watching: [{ symbol: 'DEMO3', percent: 6.2, price: 'US$50.00' }],
  news: [{ title: 'The story in one line', more: 'Two or three sentences, and which of my stocks it affects.', link: { title: 'Who published it', url: 'https://www.example.com/story' } }],
  comingUp: [{ when: 'Thu 5 am', title: 'What it is', more: 'Why it matters to me.', link: null }],
});

let real: AppServices;
beforeAll(async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }));
  vi.stubGlobal('fetch', () => Promise.reject(new Error('Tests never use the network')));
  Element.prototype.scrollTo = () => undefined;
  real = await startApp('0.0.0');
  real.setSetupStep('done');
});

async function open(screenName: string, rows: Record<string, string>[] | null) {
  const { choices } = real.workspace.get();
  const state = createStore<DriveState>({ stage: 'on', status: 'synced', problem: null, lastSyncedAt: 1, email: null });
  const sheet = { look: vi.fn(async () => rows), create: vi.fn(async () => []), isWorking: () => false, forget: () => undefined };
  const wishes = { read: vi.fn(async (): Promise<string | null> => 'More on coins'), write: vi.fn(async (_text: string) => undefined), remove: vi.fn(async () => undefined) };
  const insights = await createInsightsFeed({ sheet, wishes, driveState: state, choices, settings: createMemorySettings() });
  location.hash = `#/${screenName}`;
  await act(async () => { render(<App services={{ ...real, insights, drive: { ...real.drive, state } }} />); });
  return { sheet, wishes, choices, insights, user: userEvent.setup() };
}

it('shows the biggest move first, watched ones included', () => {
  expect(openInsightsRow(toInsightsRow(JSON.parse(example))).movers.map(({ symbol }) => symbol)).toEqual(['DEMO3', 'DEMO1']);
});

it('has no button on Home until it is set up, and then it shows', async () => {
  await open('home', null);
  expect(screen.queryByRole('button', { name: /^Insights/ })).toBeNull();
  cleanup();
  const { user, sheet, choices } = await open('insights-setup', null);
  await user.click(await screen.findByRole('button', { name: 'Make the sheet' }));
  expect(sheet.create).toHaveBeenCalledTimes(1);
  expect(choices.get().showsInsights).toBe(true);
  expect(screen.getByRole<HTMLInputElement>('checkbox', { name: /Show Insights on Home/ }).checked).toBe(true);
  cleanup();
  await open('home', null);
  expect(screen.getByRole('button', { name: 'Insights. None yet' })).toBeTruthy();
  cleanup();
});

it('shows everything closed, as plain text, with links that tell the site nothing', async () => {
  const value = JSON.parse(example) as { summary: string };
  await open('insights', [toInsightsRow({ ...value, summary: '<b>Bold</b> words' })]);
  expect(await screen.findByText('<b>Bold</b> words')).toBeTruthy();
  const all = [...document.querySelectorAll('details')];
  expect(all.length).toBe(6);
  expect(all.some((each) => each.open)).toBe(false);
  const link = within(all[1] as HTMLElement).getByText('Who published it', { exact: false }).closest('a');
  expect(link?.rel).toBe('noopener noreferrer');
  expect(link?.textContent).toContain('example.com');
  cleanup();
});

it('shows extra parts only to someone who has them, folded away', async () => {
  const value = JSON.parse(example) as object;
  await open('insights', [toInsightsRow(value)]);
  await screen.findByText('Biggest moves');
  expect(screen.queryByRole('heading', { name: 'Demo Letter' })).toBeNull();
  cleanup();
  const sections = [
    { title: 'Demo Letter', stories: [{ title: 'A point from an email', more: 'More about it.', link: { title: 'Read the post', url: 'https://www.example.com/post' } }] },
    { title: 'Nothing today', stories: [] },
  ];
  await open('insights', [toInsightsRow({ ...value, written: '2026-01-31T22:20:00Z', sections })]);
  const part = (await screen.findByRole('heading', { name: 'Demo Letter' })).closest('details');
  expect(part?.open).toBe(false);
  expect(within(part as HTMLElement).getByText('Read the post', { exact: false }).closest('a')?.href).toBe('https://www.example.com/post');
  expect(screen.queryByText('Nothing today')).toBeNull();
  cleanup();
});

it('has a button on a stock’s graph only when there is something on it, and opens just that', async () => {
  const { portfolio } = real.workspace.get();
  const stock = (symbol: string) => createInstrument('stock', symbol, symbol, 'USD');
  await portfolio.edit((data) => ({ ...data, instruments: Object.fromEntries(['DEMO1', 'DEMO2'].map((symbol) => [stock(symbol).id, stock(symbol)])), watchlist: ['stock:DEMO1', 'stock:DEMO2'] }));
  const rows = [toInsightsRow(JSON.parse(example))];
  // DEMO2 has only a figure.
  for (const [id, shows, count] of [['stock:DEMO2', true, 0], ['stock:DEMO1', false, 0], ['stock:DEMO1', true, 1]] as const) {
    const { insights, choices } = await open(`stock/${id}`, rows);
    act(() => choices.change({ showsInsights: shows }));
    await act(() => insights.check());
    expect(screen.queryAllByRole('button', { name: /^Insights on/ }), `${id} ${shows}`).toHaveLength(count);
    if (count === 0) cleanup();
  }
  await userEvent.click(screen.getByRole('button', { name: 'Insights on DEMO1' }));
  expect(await screen.findByRole('heading', { name: 'DEMO1 Insights' })).toBeTruthy();
  expect(screen.getByText('A few words')).toBeTruthy();
  expect(document.body.textContent).not.toMatch(/DEMO3|The story in one line/);
  await portfolio.undo();
  cleanup();
});

it('opens Claude for a new one, waits in yellow, then says it is here', async () => {
  const rows = [toInsightsRow(JSON.parse(example))];
  const { user, insights, choices } = await open('insights', rows);
  const ask = await screen.findByRole<HTMLAnchorElement>('link', { name: 'New Insights now' });
  expect(ask.href).toBe('https://claude.ai/code/routines');
  act(() => choices.change({ insightsTask: 'https://claude.ai/code/routines/demo' }));
  expect(ask.href).toBe('https://claude.ai/code/routines/demo');
  await user.click(ask);
  expect(screen.getByText(/Waiting for a new one/)).toBeTruthy();
  act(() => { location.hash = '#/home'; });
  expect((await screen.findByRole('button', { name: /^Insights\./ })).dataset['waiting']).toBe('true');
  rows.push(toInsightsRow({ ...(JSON.parse(example) as object), written: new Date().toISOString() }));
  await act(() => insights.check());
  expect(screen.getByRole('button', { name: 'Insights. A new one is ready' })).toBeTruthy();
  await user.click(screen.getByRole('button', { name: /Your new Insights is ready/ }));
  expect(await screen.findByText('Biggest moves')).toBeTruthy();
  expect(screen.queryByText(/Your new Insights is ready/)).toBeNull();
  act(() => choices.change({ insightsTask: '' }));
  cleanup();
});

it('puts the steps in Claude away once one has come, so a second task isn’t made by mistake', async () => {
  const { user } = await open('insights-setup', [toInsightsRow(JSON.parse(example))]);
  expect(await screen.findByText(/already writing your Insights/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Copy the words for Claude' })).toBeNull();
  expect(screen.getByRole<HTMLAnchorElement>('link', { name: 'See its times in Claude' }).href).toBe('https://claude.ai/code/routines');
  await user.click(screen.getByRole('button', { name: 'Show the steps again' }));
  // The app doesn't know the times in use, so it must not seem to.
  expect(screen.getByText(/can’t see the times your own task runs at/)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Copy the words for Claude' })).toBeTruthy();
  cleanup();
});

it('asks Claude to give the task Google Drive and Google Sheets, and nothing else', async () => {
  const { user } = await open('insights-setup', []);
  expect(screen.getByText('only Google Drive and Google Sheets')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'See the words' }));
  expect(screen.getByText(/Give it only my Google Drive and Google Sheets connectors/)).toBeTruthy();
  cleanup();
});

it('saves the link to the task, and refuses one that isn’t Claude’s', async () => {
  const { user, choices } = await open('insights-setup', []);
  const box = screen.getByLabelText('Link to your task');
  await user.type(box, 'https://example.com/task');
  await user.click(screen.getByRole('button', { name: 'Save the link' }));
  expect(screen.getByText(/isn’t a claude.ai link/)).toBeTruthy();
  expect(choices.get().insightsTask).toBe('');
  await user.clear(box);
  await user.type(box, 'https://claude.ai/code/routines/demo?x=1');
  await user.click(screen.getByRole('button', { name: 'Save the link' }));
  expect(choices.get().insightsTask).toBe('https://claude.ai/code/routines/demo');
  expect(screen.getByText('Saved ✓')).toBeTruthy();
  act(() => choices.change({ insightsTask: '' }));
  cleanup();
});

it('hides the user’s amounts when asked to', async () => {
  await open('insights', [toInsightsRow(JSON.parse(example))]);
  await screen.findByText(/−\$90/);
  act(() => real.toggleAmounts());
  expect(document.body.textContent).not.toMatch(/−\$90|\+\$300|−\$120/);
  act(() => real.toggleAmounts());
  cleanup();
});

it('shows what was asked for, saves a change, and goes back to the standard version', async () => {
  for (const from of ['insights-setup', 'insights']) {
    await open(from, []);
    expect(screen.getByRole('button', { name: 'Guide my Insights' })).toBeTruthy();
    cleanup();
  }
  const { user, wishes } = await open('insights', []);
  await user.click(screen.getByRole('button', { name: 'Guide my Insights' }));
  const box = await screen.findByRole<HTMLTextAreaElement>('textbox');
  await vi.waitFor(() => expect(box.value).toBe('More on coins'));
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Save' }).disabled).toBe(true);
  await user.type(box, ' and gold');
  wishes.write.mockRejectedValueOnce(new Error('You’re offline.'));
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(await screen.findByText('You’re offline.')).toBeTruthy();
  expect(box.value).toBe('More on coins and gold');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(await screen.findByText(/^Saved/)).toBeTruthy();
  expect(wishes.write).toHaveBeenLastCalledWith('More on coins and gold');
  await user.click(screen.getByRole('button', { name: /Reset/ }));
  await vi.waitFor(() => expect(wishes.remove).toHaveBeenCalledTimes(1));
  expect(box.value).toBe('');
  cleanup();
});

it('saves the times the user chooses, lets either be emptied, and puts them in the words for Claude', async () => {
  const boxes = () => [screen.getByLabelText<HTMLInputElement>('First time'), screen.getByLabelText<HTMLInputElement>('Second time')] as const;
  const { user, choices } = await open('insights-setup', []);
  await user.click(await screen.findByRole('button', { name: 'See the words' }));
  expect(boxes().every(({ value }) => /^\d\d:\d\d$/.test(value))).toBe(true);
  expect(choices.get().insightsTimes).toBeNull();
  fireEvent.change(boxes()[1], { target: { value: '08:30' } });
  await user.click(screen.getByRole('button', { name: 'Empty the first time' }));
  expect(boxes().map(({ value }) => value)).toEqual(['', '08:30']);
  expect(choices.get().insightsTimes).toEqual(['08:30']);
  expect(screen.getByText('Saved in this app ✓')).toBeTruthy();
  expect(screen.getByText(/^With this time, a new task will run every day at 8:30 am\./)).toBeTruthy();
  // Once for the schedule, and once for the task to know its own times.
  expect(screen.getByText(/^Please set up one scheduled task/).textContent?.match(/at 8:30 am[.,]/g)).toHaveLength(1);
  // Without a time there is nothing to ask Claude for.
  await user.click(screen.getByRole('button', { name: 'Empty the second time' }));
  expect(choices.get().insightsTimes).toEqual([]);
  expect(screen.getByText(/Choose at least one time/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Copy the words for Claude' })).toBeNull();
  expect(screen.queryByText(/^Please set up one scheduled task/)).toBeNull();
  fireEvent.change(boxes()[1], { target: { value: '07:15' } });
  cleanup();
  // It is still there next time, with the words that change a task already made.
  const again = await open('insights-setup', [toInsightsRow(JSON.parse(example))]);
  await again.user.click(await screen.findByRole('button', { name: 'Show the steps again' }));
  expect(boxes().map(({ value }) => value)).toEqual(['07:15', '']);
  expect(screen.getByText(/Change my Insights task to run at 7:15 am\. If its/)).toBeTruthy();
  await again.user.click(screen.getByRole('button', { name: 'Empty the first time' }));
  expect(screen.getByText(/^Saved in this app ✓ This doesn’t change the task you already have/)).toBeTruthy();
  act(() => choices.change({ insightsTimes: null }));
  cleanup();
});

it('says when a newer one should have come, but not over a weekend', () => {
  const closed = Date.parse('2026-01-09T21:00:00Z');
  const [after, before] = [closed + 15 * 60_000, closed - 60_000];
  expect(isBehind(after, Date.parse('2026-01-11T12:00:00Z'))).toBe(false);
  expect(isBehind(before, closed + 5 * 3_600_000)).toBe(false);
  expect(isBehind(before, closed + 7 * 3_600_000)).toBe(true);
});

it('leaves out what the shares did when they haven’t traded since the last one', async () => {
  // 7:15 am in Brisbane on a Saturday, Sunday and Monday, and on the Tuesday after a US holiday and after an ordinary Monday.
  expect(['2026-01-16T21:15Z', '2026-01-17T21:15Z', '2026-01-18T21:15Z', '2026-01-19T21:15Z', '2026-01-12T21:15Z'].map((time) => quietSince(Date.parse(time)))).toEqual([null, 'Friday', 'Friday', 'Friday', null]);
  await open('insights', [toInsightsRow({ ...JSON.parse(example) as object, written: '2026-01-31T21:20:00Z' })]);
  expect(await screen.findByText('US shares haven’t traded since Friday.')).toBeTruthy();
  expect(screen.getByText('Latest events')).toBeTruthy();
  expect(screen.queryByText(/120/)).toBeNull();
  expect(screen.queryByText('Your other stock')).toBeNull();
  cleanup();
  await open('insights', [toInsightsRow(JSON.parse(example))]);
  expect(await screen.findByText(/^Your shares at the close/)).toBeTruthy();
  expect(screen.getByText('Your other stock')).toBeTruthy();
  cleanup();
});

it('moves to the trends and back without a step to go back through, and says so when there are none', async () => {
  const { user } = await open('insights', [toInsightsRow(JSON.parse(example))]);
  await screen.findByText('Biggest moves');
  const before = history.length;
  await user.click(screen.getByRole('button', { name: 'Trends' }));
  expect(await screen.findByText(/^Nothing has been written yet/)).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Daily' }));
  expect(await screen.findByText('Biggest moves')).toBeTruthy();
  expect(history.length).toBe(before);
  cleanup();
});

it('keeps the longer look under the week’s, as plain text, with what failed shown', async () => {
  const changes = { month: 1, quarter: -12.3, half: 3, year: null };
  const look = (written: string, kind: string, reason: string | null, more: object = {}) => toTrendsRow({
    kind, written, summary: `<b>${kind}</b> summary`, markets: [], topics: [{ title: `Topic of the ${kind}`, direction: 'up', more: 'More.', wrongIf: 'It falls.', link: null }],
    shares: [{ symbol: 'DEMO1', changes, note: reason && { reason, more: 'More.', link: null } }], ...more,
  });
  await open('trends', [
    look('2026-01-02T21:30:00Z', 'month', 'An older reason', { checks: [{ title: 'An idea that failed', since: '2025-12-05', yardstick: 'DEMO9', result: 'wrong', more: 'It fell.' }] }),
    look('2026-01-09T21:30:00Z', 'week', null),
  ]);
  for (const words of ['<b>week</b> summary', '<b>month</b> summary', 'Topic of the week', 'Topic of the month', 'An older reason', 'An idea that failed', 'Wrong']) expect(await screen.findByText(words), words).toBeTruthy();
  expect(screen.getAllByText('−12.3%').length).toBeGreaterThan(0);
  cleanup();
});
