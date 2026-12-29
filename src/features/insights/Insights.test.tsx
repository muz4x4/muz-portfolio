// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, expect, it, vi } from 'vitest';
import { openInsightsRow, toInsightsRow } from '../../domain';
import { startApp, type AppServices, type DriveState } from '../../services';
import { createInsightsFeed } from '../../services/insightsFeed';
import { createStore } from '../../services/store';
import { createMemorySettings } from '../../storage';
import { App } from '../App';
import { INSIGHTS_TASK } from './insightsPrompt';
import { isBehind } from './insightsText';

/** The layout that the words for Claude ask for, so the two can't drift apart. */
const example = INSIGHTS_TASK.slice(INSIGHTS_TASK.indexOf('\n{\n'), INSIGHTS_TASK.indexOf('\n}\n') + 2)
  .replace('"open" or "closed"', '"closed"').replaceAll('https://…', 'https://www.example.com/story');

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

it('accepts the layout in the words for Claude', () => {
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
  await user.click(screen.getByRole('button', { name: 'Show the steps again' }));
  expect(screen.getByRole('button', { name: 'Copy the words for Claude' })).toBeTruthy();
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

it('says when a newer one should have come, but not over a weekend', () => {
  const closed = Date.parse('2026-01-09T21:00:00Z');
  const [after, before] = [closed + 15 * 60_000, closed - 60_000];
  expect(isBehind(after, Date.parse('2026-01-11T12:00:00Z'))).toBe(false);
  expect(isBehind(before, closed + 3_600_000)).toBe(false);
  expect(isBehind(before, closed + 3 * 3_600_000)).toBe(true);
});
