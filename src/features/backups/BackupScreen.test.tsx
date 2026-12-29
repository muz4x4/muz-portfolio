// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { startApp, type AppServices, type DriveState } from '../../services';
import { createStore } from '../../services/store';
import { App } from '../App';

let real: AppServices;
beforeAll(async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }));
  vi.stubGlobal('fetch', () => Promise.reject(new Error('Tests never use the network')));
  Element.prototype.scrollTo = () => undefined;
  real = await startApp('0.0.0');
  real.setSetupStep('done');
});
afterEach(cleanup);

const signIn = vi.fn(async () => true);
async function open(status: DriveState['status']) {
  signIn.mockClear();
  const state = createStore<DriveState>({ stage: 'on', status, problem: null, lastSyncedAt: 1, email: null });
  const backUpNow = async () => {
    state.set({ ...state.get(), status: 'sign-in' });
    throw new Error('Sign in to Google again first.');
  };
  location.hash = '#/backup';
  await act(async () => { render(<App services={{ ...real, drive: { ...real.drive, state, backUpNow, signIn } }} />); });
}

it('offers the sign-in in the message when a backup stops for it', async () => {
  const user = userEvent.setup();
  await open('synced');
  await user.click(screen.getByRole('button', { name: 'Back up now' }));
  const message = screen.getByRole('region', { name: 'Backing up to Google Drive' });
  await within(message).findByText('Sign in to Google again first.');
  expect(screen.queryByRole('button', { name: 'Back up now' })).toBeNull();
  await user.click(within(message).getByRole('button', { name: 'Sign in to Google' }));
  expect(signIn).toHaveBeenCalledTimes(1);
});

it('offers it straight away when Google is already known to want it', async () => {
  await open('sign-in');
  expect(screen.queryByRole('button', { name: 'Back up now' })).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Sign in to Google' }));
  expect(signIn).toHaveBeenCalledTimes(1);
});

it('keeps your own passphrase when the suggested words arrive late', async () => {
  const user = userEvent.setup();
  let arrive: (words: string) => void = () => undefined;
  const backups = { ...real.backups, suggestPassphrase: () => new Promise<string>((resolve) => { arrive = resolve; }) };
  location.hash = '#/backup';
  await act(async () => { render(<App services={{ ...real, backups }} />); });
  await user.click(screen.getByRole('button', { name: 'Type my own instead' }));
  await user.type(screen.getByLabelText('Your own passphrase'), 'made up words for tests');
  await user.type(screen.getByLabelText('Type it again'), 'made up words for tests');
  await user.click(screen.getByRole('checkbox'));
  await act(async () => arrive('four suggested random words'));
  expect(screen.getByRole<HTMLInputElement>('checkbox').checked).toBe(true);
  expect(screen.getByRole('button', { name: 'Use this passphrase' })).toBeTruthy();
});
