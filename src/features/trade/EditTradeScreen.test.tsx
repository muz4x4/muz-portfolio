// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { createInstrument, EMPTY_PORTFOLIO, saveTrade, type Trade } from '../../domain';
import { startApp, type AppServices } from '../../services';
import { App } from '../App';

const demo = createInstrument('stock', 'DEMO1', 'Demo Company 1', 'USD');
const buy: Trade = { id: 'a', instrumentId: demo.id, side: 'buy', units: 100, priceEach: 10, totalHome: 1500, date: '2026-01-05', reference: 'X1001~1001', source: 'file', enteredAt: 1 };

let app: AppServices;
beforeAll(async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }));
  vi.stubGlobal('fetch', () => Promise.reject(new Error('Tests never use the network')));
  Element.prototype.scrollTo = () => undefined;
  app = await startApp('0.0.0');
  app.setSetupStep('done');
});
beforeEach(async () => {
  const start = saveTrade(EMPTY_PORTFOLIO, demo, buy);
  if (start.ok) await app.workspace.get().portfolio.restore(start.portfolio);
});
afterEach(cleanup);

async function open(hash: string) {
  cleanup();
  location.hash = hash;
  await act(async () => { render(<App services={app} />); });
}
const units = () => app.workspace.get().portfolio.get().portfolio.trades.map((trade) => trade.units);
const button = (name: string | RegExp) => screen.getByRole('button', { name });
async function correct(user: ReturnType<typeof userEvent.setup>, value: string) {
  await open('#/edit-trade/a');
  await user.click(button('correct this trade'));
  await user.clear(screen.getByLabelText('Units'));
  await user.type(screen.getByLabelText('Units'), value);
}

it('opens a broker’s trade to read, and Cancel leaves it alone', async () => {
  const user = userEvent.setup();
  await open('#/edit-trade/a');
  expect(screen.queryByLabelText('Units')).toBeNull();
  expect(screen.queryByRole('button', { name: /Save|Delete/ })).toBeNull();
  await correct(user, '110');
  await user.click(button('Cancel'));
  expect(screen.queryByLabelText('Units')).toBeNull();
  expect(units()).toEqual([100]);
});

it('lists a correction beside the broker’s figures, and puts them back as a change that Undo can take back', async () => {
  const user = userEvent.setup();
  await correct(user, '110');
  await user.click(button('Save changes'));
  await vi.waitFor(() => expect(units()).toEqual([110]));

  await open('#/changes');
  const row = screen.getByRole('row', { name: /Units/ });
  expect(within(row).getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['100', '110']);
  await user.click(button('Put back the broker’s'));
  await vi.waitFor(() => expect(units()).toEqual([100]));
  expect(await screen.findByText(/^None\. Every trade/)).toBeTruthy();
  expect(screen.getByText('Changed: Bought 110 DEMO1, now 100')).toBeTruthy();
  await act(async () => { await app.workspace.get().portfolio.undo(); });
  expect(units()).toEqual([110]);
  expect(button('Put back the broker’s')).toBeTruthy();
});

it('goes back to before any change in the list, and brings them back', async () => {
  const user = userEvent.setup();
  const { portfolio } = app.workspace.get();
  for (const count of [110, 120, 130]) await portfolio.saveTrade(demo, { ...buy, units: count });
  await open('#/changes');
  const names = () => screen.getAllByRole('button', { name: /^(Go back|Bring back)$/ }).map((each) => each.textContent);
  expect(names()).toEqual(['Go back', 'Go back', 'Go back']);
  await user.click(screen.getAllByRole('button', { name: 'Go back' })[1] as HTMLElement);
  await vi.waitFor(() => expect(units()).toEqual([110]));
  expect(names()).toEqual(['Bring back', 'Bring back', 'Go back']);
  expect(screen.getByText('Changed: Bought 120 DEMO1, now 130')).toBeTruthy();
  await user.click(screen.getAllByRole('button', { name: 'Bring back' })[0] as HTMLElement);
  await vi.waitFor(() => expect(units()).toEqual([130]));
  expect(names()).toEqual(['Go back', 'Go back', 'Go back']);
});
