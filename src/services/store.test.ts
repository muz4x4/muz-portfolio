import { expect, it, vi } from 'vitest';
import { createKeyedStore, createStore } from './store';

it('tells listeners about a change, and not about the same value', () => {
  const store = createStore(1);
  const listener = vi.fn();
  const stop = store.subscribe(listener);
  store.set(1);
  store.set(2);
  stop();
  store.set(3);
  expect(listener).toHaveBeenCalledTimes(1);
  expect(store.get()).toBe(3);
});

it('gathers fast changes together and wakes only what changed', () => {
  vi.useFakeTimers();
  const store = createKeyedStore<number>(250);
  const one = vi.fn();
  const two = vi.fn();
  const any = vi.fn();
  store.subscribe('one', one);
  store.subscribe('two', two);
  store.subscribeAll(any);
  for (let n = 0; n < 50; n += 1) store.set('one', n);
  vi.advanceTimersByTime(250);
  expect(one).toHaveBeenCalledTimes(1);
  expect(two).not.toHaveBeenCalled();
  expect(any).toHaveBeenCalledTimes(1);
  expect(store.get('one')).toBe(49);
  vi.useRealTimers();
});
