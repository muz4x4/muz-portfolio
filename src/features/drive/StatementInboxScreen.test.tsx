// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { startApp, type AppServices, type DriveState, type InboxContents } from '../../services';
import { createStatementLoader } from '../../services/statementLoader';
import { createStore } from '../../services/store';
import { boughtLine, dividendLine, inboxStatement, PORTFOLIO_BEFORE_STATEMENTS, type MadeUpStatement } from '../../services/testing';
import { App } from '../App';

let real: AppServices;
beforeAll(async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }));
  vi.stubGlobal('fetch', () => Promise.reject(new Error('Tests never use the network')));
  Element.prototype.scrollTo = () => undefined;
  real = await startApp('0.0.0');
  real.setSetupStep('done');
});
beforeEach(async () => {
  const { portfolio, choices } = real.workspace.get();
  await portfolio.restore(PORTFOLIO_BEFORE_STATEMENTS);
  choices.change({ accounts: [], doneStatements: [], loadsStatements: false });
});
afterEach(cleanup);

async function open(...sources: MadeUpStatement[]) {
  const contents: InboxContents = { statements: await Promise.all(sources.map(inboxStatement)), unreadable: ['demo-1'] };
  const state = createStore<DriveState>({ stage: 'on', status: 'synced', problem: null, lastSyncedAt: 1, email: null });
  const { portfolio, choices } = real.workspace.get();
  const statements = createStatementLoader({ inbox: { look: async () => contents, create: async () => contents, isWorking: () => false, forget: () => undefined }, driveState: state, portfolio, choices });
  location.hash = '#/statement-inbox';
  await act(async () => { render(<App services={{ ...real, statements, drive: { ...real.drive, state } }} />); });
  return { portfolio, choices };
}
const button = (name: string | RegExp) => screen.getByRole('button', { name });

it('asks about the account, loads when switched on, and undoes the lot from the message', async () => {
  const user = userEvent.setup();
  const { portfolio, choices } = await open({ printed: '6 January 2026', lines: [boughtLine()] }, { printed: '9 January 2026', opening: 8500, lines: [dividendLine()] });
  expect(screen.getAllByText('From an account you haven’t loaded before')).toHaveLength(2);
  expect(screen.getByText(/1 row failed a check/)).toBeTruthy();
  await user.click(button(/06.*2026|Jan 6|6 Jan/));
  await user.click(button('Yes, it’s mine to load'));
  expect(await screen.findAllByText('New, and it all adds up')).toHaveLength(2);
  expect(portfolio.get().portfolio.trades).toHaveLength(0);

  await user.click(screen.getByRole('checkbox'));
  expect(await screen.findByText('2 statements loaded')).toBeTruthy();
  expect(portfolio.get().portfolio.trades).toHaveLength(1);
  await user.click(button('Undo'));
  expect(await screen.findAllByText('Left out')).toHaveLength(2);
  expect(portfolio.get().portfolio.trades).toHaveLength(0);
  expect(choices.get().doneStatements).toHaveLength(2);
});

it('lets the user check an unclear one and load it themselves, or leave it out', async () => {
  const user = userEvent.setup();
  const { portfolio, choices } = await open({ printed: '6 January 2026', opening: 9000, lines: [boughtLine()] });
  await user.click(button(/2026/));
  await user.click(button('Yes, it’s mine to load'));
  const doubt = /Its cash is \$1,000.00 less than your records come to/;
  expect(await screen.findByText(doubt)).toBeTruthy();
  await user.click(button(/2026/));
  await user.click(button('Check and load'));
  await user.click(button('Save'));
  expect(await screen.findByText('Loaded and saved.')).toBeTruthy();
  expect([portfolio.get().portfolio.trades.length, choices.get().doneStatements.length]).toEqual([1, 1]);
  await user.click(button('Done'));
  expect(await screen.findByText('In your portfolio')).toBeTruthy();
});

it('keeps a stranger’s statement out once the user has said no', async () => {
  const user = userEvent.setup();
  const { portfolio } = await open({ printed: '6 January 2026', lines: [boughtLine()] });
  await user.click(button(/2026/));
  await user.click(button('Leave it out'));
  expect(await screen.findByText('Left out')).toBeTruthy();
  expect(portfolio.get().portfolio.trades).toHaveLength(0);
});

it('opens from the message to what each statement changed, one that changed nothing included', async () => {
  const user = userEvent.setup();
  const sources: MadeUpStatement[] = [{ printed: '6 January 2026', lines: [boughtLine()] }, { printed: '9 January 2026', opening: 8500, lines: [dividendLine()] }, { printed: '10 January 2026', opening: 8515 }];
  const { portfolio } = await open(...sources);
  await user.click(screen.getAllByRole('button', { name: /2026/ })[0] as HTMLElement);
  await user.click(button('Yes, it’s mine to load'));
  await screen.findAllByText('New, and it all adds up');
  await user.click(button('Load 3 statements'));
  await user.click(await screen.findByRole('button', { name: /See what changed/ }));

  const parts = (await screen.findAllByRole('group')).map(({ textContent }) => textContent);
  expect(parts).toHaveLength(3);
  expect(parts[0]).toMatch(/No trades or payments, so nothing changed.*Cash: no change.*Still \$8,515.00/);
  expect(parts[1]).toMatch(/1 cash line.*Cash: \$8,500.00 → \$8,515.00/);
  expect(parts[2]).toMatch(/1 trade.*Cash: \$10,000.00 → \$8,500.00.*DEMA: 0 → 100 units.*Average cost: none → \$15.00.*Bought 100/);
  expect(screen.queryByText('3 statements loaded')).toBeNull();

  await user.click(button('Undo them all'));
  await vi.waitFor(() => expect(portfolio.get().portfolio.trades).toHaveLength(0));
});
