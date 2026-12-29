// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { EMPTY_PORTFOLIO, setCash } from '../domain';
import { startApp, type AppServices } from '../services';
import { App } from './App';

let app: AppServices;
beforeAll(async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }));
  vi.stubGlobal('fetch', () => Promise.reject(new Error('Tests never use the network')));
  Element.prototype.scrollTo = () => undefined;
  app = await startApp('0.0.0');
  app.setSetupStep('done');
});
beforeEach(async () => {
  await app.workspace.get().portfolio.restore(EMPTY_PORTFOLIO);
  location.hash = '#/settings';
  await act(async () => { render(<App services={app} />); });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const store = () => app.workspace.get().portfolio;
const change = (balance: number) => act(async () => { await store().edit((data) => setCash(data, { id: `c${balance}`, balance, enteredAt: balance, note: null })); });
const press = (name: string) => act(async () => { fireEvent.click(screen.getByRole('button', { name })); });
const entries = () => store().get().portfolio.cashEntries;
const bar = (text: string) => screen.queryByText(text);

it('says what changed, undoes and redoes it, and says where the list is only the first few times', async () => {
  await change(5);
  expect(bar('Cash set to $5.00')).toBeTruthy();
  expect(bar('See all in Settings, Changes')).toBeTruthy();
  await press('Undo');
  await waitFor(() => expect(entries()).toHaveLength(0));
  expect(bar('Undone. Cash set to $5.00')).toBeTruthy();
  await press('Redo');
  await waitFor(() => expect(entries()).toHaveLength(1));
  await change(6);
  expect(bar('Cash set to $6.00')).toBeTruthy();
  expect(screen.queryByText('See all in Settings, Changes')).toBeNull();
});

it('leaves after 8 seconds, and comes back for the next change', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  await change(5);
  act(() => { vi.advanceTimersByTime(7_900); });
  expect(bar('Cash set to $5.00')).toBeTruthy();
  act(() => { vi.advanceTimersByTime(200); });
  expect(bar('Cash set to $5.00')).toBeNull();
  expect(store().steps.get().past).toHaveLength(1);
  await change(6);
  expect(bar('Cash set to $6.00')).toBeTruthy();
});

it('can be swiped away, but not by a small slip', async () => {
  await change(5);
  const drag = (by: number) => {
    const target = screen.getByText('Cash set to $5.00');
    fireEvent.pointerDown(target, { clientX: 100, clientY: 10 });
    fireEvent.pointerMove(target, { clientX: 100 + by, clientY: 10 });
    fireEvent.pointerUp(target);
  };
  drag(20);
  expect(bar('Cash set to $5.00')).toBeTruthy();
  drag(90);
  expect(bar('Cash set to $5.00')).toBeNull();
});

it('stays away from the list itself, and goes when nothing can be undone any more', async () => {
  await change(5);
  await act(async () => { await store().restore(EMPTY_PORTFOLIO); });
  expect(bar('Cash set to $5.00')).toBeNull();
  await act(async () => { location.hash = '#/changes'; });
  await change(6);
  expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Go back' })).toBeTruthy();
});
