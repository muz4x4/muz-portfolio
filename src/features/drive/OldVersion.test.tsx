// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { startApp, type DriveState, type UpdateState } from '../../services';
import { createStore } from '../../services/store';
import { App } from '../App';

afterEach(cleanup);

it('tells the user on Home that this device needs an update, and leads to it', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }));
  vi.stubGlobal('fetch', () => Promise.reject(new Error('Tests never use the network')));
  Element.prototype.scrollTo = () => undefined;
  const real = await startApp('0.0.0');
  real.setSetupStep('done');
  const drive = createStore<DriveState>({ stage: 'on', status: 'old-version', problem: null, lastSyncedAt: 1, email: null });
  const state = createStore<UpdateState>({ stage: 'current' });
  const check = vi.fn(async () => undefined);
  const user = userEvent.setup();
  location.hash = '#/home';
  await act(async () => { render(<App services={{ ...real, drive: { ...real.drive, state: drive }, updates: { ...real.updates, state, check } }} />); });

  expect(screen.getByText('Another device has a newer version of the app.')).toBeTruthy();
  expect(screen.getByRole('button', { name: /Update needed/ })).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Check for update' }));
  expect(check).toHaveBeenCalledTimes(1);
  expect(await screen.findByText(/No update found yet/)).toBeTruthy();

  act(() => state.set({ stage: 'ready', version: '9.9.9' }));
  await user.click(screen.getByRole('button', { name: 'Update now' }));
  expect(screen.getByRole('alertdialog', { name: 'Update to 9.9.9 now?' })).toBeTruthy();

  act(() => drive.set({ ...drive.get(), status: 'synced' }));
  expect(screen.queryByText('Another device has a newer version of the app.')).toBeNull();
});
