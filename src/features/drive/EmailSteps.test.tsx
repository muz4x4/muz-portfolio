// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { startApp, type AppServices, type DriveState, type InboxContents } from '../../services';
import { createStatementLoader } from '../../services/statementLoader';
import { createStore } from '../../services/store';
import { App } from '../App';
import { STEPS } from '../setup/steps';

let real: AppServices;
beforeAll(async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }));
  vi.stubGlobal('fetch', () => Promise.reject(new Error('Tests never use the network')));
  Element.prototype.scrollTo = () => undefined;
  Element.prototype.scrollIntoView = () => undefined;
  real = await startApp('0.0.0');
});
afterEach(cleanup);

const EMPTY: InboxContents = { statements: [], unreadable: [] };
const LAST_STEP = STEPS.length - 1;

async function open(stage: DriveState['stage'], step: number | 'done') {
  let sheet: InboxContents | null = step === 'done' ? EMPTY : null;
  const state = createStore<DriveState>({ stage, status: 'synced', problem: null, lastSyncedAt: 1, email: null });
  const { portfolio, choices } = real.workspace.get();
  choices.change({ loadsStatements: false });
  const statements = createStatementLoader({ inbox: { look: async () => sheet, create: async () => (sheet = EMPTY), isWorking: () => false, forget: () => undefined }, driveState: state, portfolio, choices });
  real.setSetupStep(step);
  location.hash = step === 'done' ? '#/statement-inbox' : '#/home';
  await act(async () => { render(<App services={{ ...real, statements, drive: { ...real.drive, state } }} />); });
  return choices;
}
const button = (name: string | RegExp) => screen.getByRole('button', { name });

it('is the last step of setup, and does it all: the sheet, Claude’s words and the switch', async () => {
  const user = userEvent.setup();
  const choices = await open('on', LAST_STEP);
  await user.click(await screen.findByRole('button', { name: 'Make the sheet' }));
  expect(await screen.findByText(/sheet is ready/)).toBeTruthy();

  await user.click(button('Copy the words for Claude'));
  const words = await navigator.clipboard.readText();
  for (const needed of ['scripts/read-statement.ts', '"Statement inbox"', '"IG statements"', '"IG statements done"', 'version, key, contents and checksum']) expect(words).toContain(needed);

  expect(button('Finish without it')).toBeTruthy();
  await user.click(screen.getByRole('checkbox'));
  expect(choices.get().loadsStatements).toBe(true);
  await user.click(button('Finish'));
  expect(real.setupStep.get()).toBe('done');
});

it('says what it needs when Google Drive isn’t connected, and can still be skipped', async () => {
  await open('off', LAST_STEP);
  expect(screen.getByText(/This needs Google Drive/)).toBeTruthy();
  expect(screen.queryByRole('checkbox')).toBeNull();
  expect(button('Finish without it')).toBeTruthy();
});

it('can be found later on the Statement inbox', async () => {
  await open('on', 'done');
  await userEvent.click(await screen.findByRole('button', { name: /load statements from email/ }));
  expect(screen.getByText(/paid Claude account/)).toBeTruthy();
});
