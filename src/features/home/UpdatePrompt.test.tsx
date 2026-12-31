// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { EMPTY_PORTFOLIO, setCash } from '../../domain';
import { startApp, type AppServices } from '../../services';
import { createStore } from '../../services/store';
import type { UpdateState } from '../../services/updates';
import { App } from '../App';

let real: AppServices;
beforeAll(async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }));
  vi.stubGlobal('fetch', () => Promise.reject(new Error('Tests never use the network')));
  Element.prototype.scrollTo = () => undefined;
  real = await startApp('1.0.0');
  real.setSetupStep('done');
});
beforeEach(() => real.workspace.get().portfolio.restore(EMPTY_PORTFOLIO));
afterEach(cleanup);

const switchNow = vi.fn();
const reopen = vi.fn();
async function open(update: UpdateState, isWorking = () => false) {
  switchNow.mockClear();
  location.hash = '#/home';
  const updates = { ...real.updates, version: '1.0.0', state: createStore(update), switchNow, reopen, isQuiet: () => false };
  await act(async () => { render(<App services={{ ...real, updates, drive: { ...real.drive, isWorking } }} />); });
}
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });
const READY: UpdateState = { stage: 'ready', version: '1.1.0', isOverdue: false };

it('asks on Home, and updates only on a yes', async () => {
  const user = userEvent.setup();
  await open(READY);
  await user.click(button(/^Version/));
  expect(screen.getByRole('alertdialog', { name: 'Update to 1.1.0 now?' })).toBeTruthy();
  expect(screen.queryByText(/still undo|sync or backup|last backup/)).toBeNull();
  await user.click(button('Later'));
  expect(screen.queryByRole('alertdialog')).toBeNull();
  expect(location.hash).toBe('#/home');
  expect(switchNow).not.toHaveBeenCalled();
  await user.click(button(/^Version/));
  await user.click(button('Update'));
  expect(switchNow).toHaveBeenCalledTimes(1);
  expect(button('Updating…').disabled).toBe(true);
});

it('offers to open the app again when a download is going nowhere', async () => {
  const user = userEvent.setup();
  await open({ stage: 'downloading', isSlow: true, hasReopened: false });
  expect(screen.getByText(/taking longer than usual/)).toBeTruthy();
  await user.click(button('Open the app again now'));
  expect(reopen).toHaveBeenCalledTimes(1);
});

it('says on Home to close the app fully when opening it again did not help', async () => {
  await open({ stage: 'downloading', isSlow: true, hasReopened: true });
  expect(screen.getByText(/close the app fully/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Open the app again now' })).toBeNull();
});

it('says on Home when a new version is here but opening the app again did not switch to it', async () => {
  await open({ ...READY, isOverdue: true });
  expect(screen.getByText(/hasn’t taken over/)).toBeTruthy();
  await userEvent.click(button('Update now'));
  expect(screen.getByRole('alertdialog', { name: 'Update to 1.1.0 now?' })).toBeTruthy();
});

it('says nothing on Home about a download that has only just begun', async () => {
  await open({ stage: 'downloading', isSlow: false, hasReopened: false });
  expect(screen.queryByText(/longer than usual|close the app fully/)).toBeNull();
});

it('says what updating would take away, and waits for a sync to finish', async () => {
  const user = userEvent.setup();
  let isWorking = true;
  await open(READY, () => isWorking);
  await act(async () => { await real.workspace.get().portfolio.edit((data) => setCash(data, { id: 'c', balance: 5, enteredAt: 1, note: null })); });
  await user.click(button(/^Version/));
  expect(screen.getByText(/can still undo/)).toBeTruthy();
  expect(screen.getByText(/changed since your last backup/)).toBeTruthy();
  expect(button('Update').disabled).toBe(true);
  isWorking = false;
  await vi.waitFor(() => expect(button('Update').disabled).toBe(false), { timeout: 2_000 });
  await user.click(button('Back up first'));
  expect(location.hash).toBe('#/backup');
  expect(screen.queryByRole('alertdialog')).toBeNull();
});

it('opens Settings when there is nothing to update to', async () => {
  await open({ stage: 'current' });
  await userEvent.click(button(/^Version/));
  expect(location.hash).toBe('#/settings');
});

it('says on Home why a new version is waiting, and leads to the update', async () => {
  const user = userEvent.setup();
  await open(READY);
  expect(screen.queryByText(/new version is waiting/)).toBeNull();
  await act(async () => { await real.workspace.get().portfolio.edit((data) => setCash(data, { id: 'c', balance: 5, enteredAt: 1, note: null })); });
  expect(await screen.findByText(/^The new version is waiting. You can still undo your last change/, {}, { timeout: 2_000 })).toBeTruthy();
  await user.click(button('Update now'));
  expect(screen.getByRole('alertdialog', { name: 'Update to 1.1.0 now?' })).toBeTruthy();
});
