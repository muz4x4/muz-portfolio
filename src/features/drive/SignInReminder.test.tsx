// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { EMPTY_PORTFOLIO, setCash } from '../../domain';
import { startApp, type AppServices, type DriveState, type UpdateState } from '../../services';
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
beforeEach(() => real.workspace.get().portfolio.restore(EMPTY_PORTFOLIO));
afterEach(cleanup);

const signIn = vi.fn(async () => true);
async function open({ needsUser = true, update = { stage: 'current' } as UpdateState, putOffAt = null as number | null, hash = '#/home' } = {}) {
  location.hash = hash;
  const state = createStore<DriveState>({ stage: 'on', status: 'sign-in', problem: null, lastSyncedAt: 1, email: null });
  const updates = createStore(update);
  let isPutOff = putOffAt !== null;
  const services = { ...real, isSignInPutOff: () => isPutOff, putOffSignIn: () => void (isPutOff = true), updates: { ...real.updates, state: updates }, drive: { ...real.drive, state, signIn, needsUser: () => needsUser } };
  await act(async () => { render(<App services={services} />); });
  return updates;
}
const reminder = () => screen.queryByRole('alertdialog', { name: 'Sign in to Google again' });

it('asks the user to sign in when only they can, without holding up a new version', async () => {
  await open();
  expect(reminder()).toBeTruthy();
  expect(real.whatHolds()).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Sign in to Google' }));
  expect(signIn).toHaveBeenCalledTimes(1);
});

it('leaves it once put off', async () => {
  await open();
  await userEvent.click(screen.getByRole('button', { name: /Not now/ }));
  await vi.waitFor(() => expect(reminder()).toBeNull(), { timeout: 2_000 });
});

it('stays away while the app can renew the sign-in by itself, and where the button already is', async () => {
  await open({ needsUser: false });
  expect(reminder()).toBeNull();
  cleanup();
  await open({ hash: '#/drive' });
  expect(reminder()).toBeNull();
});

it('lets a new version go first, unless that is overdue', async () => {
  const updates = await open({ update: { stage: 'ready', version: '1.1.0', isOverdue: false } });
  expect(reminder()).toBeNull();
  act(() => updates.set({ stage: 'ready', version: '1.1.0', isOverdue: true }));
  expect(reminder()).toBeTruthy();
});

it('waits while leaving for Google would lose something, such as Undo', async () => {
  await real.workspace.get().portfolio.edit((data) => setCash(data, { id: 'c', balance: 5, enteredAt: 1, note: null }));
  await open();
  expect(reminder()).toBeNull();
});
