// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { startApp, type AppServices, type DriveState } from '../../services';
import { createStatementLoader } from '../../services/statementLoader';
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

/** The app only learns that the sign-in has lapsed when it asks Drive for something. */
async function open(screenName: string, status: DriveState['status'] = 'synced') {
  signIn.mockClear();
  const state = createStore<DriveState>({ stage: 'on', status, problem: null, lastSyncedAt: 1, email: null });
  const refuse = async () => {
    state.set({ ...state.get(), status: 'sign-in' });
    throw new Error('Sign in to Google again first.');
  };
  const { portfolio, choices } = real.workspace.get();
  const statements = createStatementLoader({ inbox: { look: refuse, create: refuse, isWorking: () => false, forget: () => undefined }, driveState: state, portfolio, choices });
  location.hash = `#/${screenName}`;
  await act(async () => { render(<App services={{ ...real, statements, drive: { ...real.drive, state, listBackups: refuse, signIn } }} />); });
}

it.each(['statement-inbox', 'restore', 'backup', 'drive'])('offers one sign-in button on the %s screen, and nothing that can’t work without it', async (name) => {
  await open(name, name === 'statement-inbox' || name === 'restore' ? 'synced' : 'sign-in');
  await userEvent.click(await screen.findByRole('button', { name: 'Sign in to Google' }));
  expect(signIn).toHaveBeenCalledTimes(1);
  for (const useless of ['Check again', 'Make the sheet', 'Back up now', 'Sync now']) expect(screen.queryByRole('button', { name: useless })).toBeNull();
});
