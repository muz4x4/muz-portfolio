import { expect, it, vi } from 'vitest';
import { stayAwake } from './stayAwake';

function device({ refuses = false, isMissing = false } = {}) {
  const page = Object.assign(new EventTarget(), { visibilityState: 'visible' as DocumentVisibilityState });
  const locks: { released: boolean; release: () => Promise<void> }[] = [];
  const state = { refuses };
  const request = vi.fn(async () => {
    if (state.refuses) throw new DOMException('Low Power Mode', 'NotAllowedError');
    const lock = Object.assign(new EventTarget(), {
      released: false,
      async release() {
        lock.released = true;
        lock.dispatchEvent(new Event('release'));
      },
    });
    locks.push(lock);
    return lock as unknown as WakeLockSentinel;
  });
  const onChange = vi.fn();
  const stop = stayAwake(onChange, { wakeLock: isMissing ? undefined : { request }, page: page as unknown as Document });
  const settle = () => new Promise((done) => setTimeout(done));
  return { page, locks, state, request, onChange, stop, settle };
}

it('keeps the screen on, and lets it go when stopped', async () => {
  const { locks, onChange, stop, settle } = device();
  await settle();
  expect(onChange.mock.calls).toEqual([[true]]);
  stop();
  expect(locks[0]?.released).toBe(true);
  expect(onChange).toHaveBeenCalledTimes(1);
});

it('asks again after the app was hidden', async () => {
  const { page, locks, request, settle } = device();
  await settle();
  page.visibilityState = 'hidden';
  await locks[0]?.release();
  page.dispatchEvent(new Event('visibilitychange'));
  await settle();
  expect(request).toHaveBeenCalledTimes(1);
  page.visibilityState = 'visible';
  page.dispatchEvent(new Event('visibilitychange'));
  await settle();
  expect(request).toHaveBeenCalledTimes(2);
});

it('says when the device refuses, and tries again at a touch', async () => {
  const { page, state, onChange, settle } = device({ refuses: true });
  await settle();
  expect(onChange).toHaveBeenLastCalledWith(false);
  state.refuses = false;
  page.dispatchEvent(new Event('pointerdown'));
  await settle();
  expect(onChange).toHaveBeenLastCalledWith(true);
});

it('says when the device has no way to do it', () => {
  expect(device({ isMissing: true }).onChange).toHaveBeenLastCalledWith(false);
});

it('lets go of a lock that arrives after it was stopped', async () => {
  const { locks, onChange, stop, settle } = device();
  stop();
  await settle();
  expect(locks[0]?.released).toBe(true);
  expect(onChange).not.toHaveBeenCalled();
});
