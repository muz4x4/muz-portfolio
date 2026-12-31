// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { startApp, type AppServices, type Hold } from '../services';
import { createStore } from '../services/store';
import { App } from './App';

let real: AppServices;
beforeAll(async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }));
  vi.stubGlobal('fetch', () => Promise.reject(new Error('Tests never use the network')));
  Element.prototype.scrollTo = () => undefined;
  real = await startApp('0.0.0');
  real.setSetupStep('done');
});
afterEach(cleanup);

const switchNow = vi.fn();
async function open(hold: Hold | null, hash = '#/trade', { isQuiet = true, isWorking = false } = {}) {
  switchNow.mockClear();
  location.hash = hash;
  const quiet = { is: isQuiet };
  const updates = { ...real.updates, state: createStore({ stage: 'ready' as const, version: '1.1.0', isOverdue: false }), switchNow, isQuiet: () => quiet.is };
  await act(async () => { render(<App services={{ ...real, whatHolds: () => hold, updates, drive: { ...real.drive, isWorking: () => isWorking } }} />); });
  return quiet;
}
const popUp = () => screen.queryByRole('alertdialog', { name: 'New version waiting' });
const appears = () => screen.findByRole('alertdialog', { name: 'New version waiting' }, { timeout: 2_500 });
const pause = () => act(() => new Promise((resolve) => { setTimeout(resolve, 1_300); }));

it('names what to finish, over the screen that is open, and leaves it alone after that', async () => {
  await open('screen');
  expect((await appears()).textContent).toContain('Save this trade, or leave the screen, to finish updating.');
  await userEvent.click(screen.getByRole('button', { name: 'Go back to it' }));
  await pause();
  expect(popUp()).toBeNull();
  expect(switchNow).not.toHaveBeenCalled();
});

it('waits until the user has paused', async () => {
  const quiet = await open('typing', '#/trade', { isQuiet: false });
  await pause();
  expect(popUp()).toBeNull();
  quiet.is = true;
  expect((await appears()).textContent).toContain('isn’t saved yet');
  expect(screen.getByRole('button', { name: 'Update now without saving' })).toBeTruthy();
});

it('updates at once when only undo would be lost', async () => {
  await open('undo', '#/cash');
  await appears();
  await userEvent.click(screen.getByRole('button', { name: 'Update now' }));
  expect(switchNow).toHaveBeenCalledTimes(1);
});

it('never cuts off a sync', async () => {
  await open('undo', '#/cash', { isWorking: true });
  await appears();
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Update now' }).disabled).toBe(true);
});

it.each<[string, Hold | null, string]>([['nothing holds it', null, '#/cash'], ['it will pass by itself', 'moment', '#/cash'], ['a save failed, which has its own message', 'unsaved', '#/cash'], ['the ticker is on', 'screen', '#/ticker/crypto:BTC']])('says nothing when %s', async (_, hold, hash) => {
  await open(hold, hash);
  await pause();
  expect(popUp()).toBeNull();
});
