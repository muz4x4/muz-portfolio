// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { startApp, type DriveState } from '../../services';
import { createSharedSummary } from '../../services/sharedSummary';
import { createStore } from '../../services/store';
import { App } from '../App';

it('is off at first, warns, shows exactly what is shared, and shares only once turned on', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }));
  vi.stubGlobal('fetch', () => Promise.reject(new Error('Tests never use the network')));
  Element.prototype.scrollTo = () => undefined;
  const real = await startApp('0.0.0');
  real.setSetupStep('done');
  const { portfolio, choices } = real.workspace.get();
  const state = createStore<DriveState>({ stage: 'on', status: 'synced', problem: null, lastSyncedAt: 1, email: null });
  const file = { write: vi.fn(async (_text: string) => undefined), remove: vi.fn(async () => undefined), isWorking: () => false, forget: () => undefined };
  const summary = createSharedSummary({ file, driveState: state, portfolio, choices, write: () => ({ text: real.summary.preview(), isComplete: true }) });
  location.hash = '#/assistant-summary';
  await act(async () => { render(<App services={{ ...real, summary, drive: { ...real.drive, state } }} />); });
  const user = userEvent.setup();

  const box = screen.getByRole<HTMLInputElement>('checkbox');
  expect(box.checked).toBe(false);
  expect(screen.getByText('This file isn’t locked.')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'See exactly what’s in it' }));
  expect(screen.getByText(/Holdings: none/)).toBeTruthy();
  expect(file.write).not.toHaveBeenCalled();

  await user.click(box);
  expect(await screen.findByText(/^Written /)).toBeTruthy();
  expect(file.write.mock.calls[0]?.[0]).toContain('Holdings: none');
  await user.click(box);
  await vi.waitFor(() => expect(file.remove).toHaveBeenCalledTimes(1));
});
