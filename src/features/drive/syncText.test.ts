import { expect, it } from 'vitest';
import { describeAge, describeSync } from './syncText';

const state = { stage: 'on' as const, problem: null, lastSyncedAt: 0, email: null };

it('puts anything the user must settle ahead of a sync that went well', () => {
  expect(describeSync({ ...state, status: 'synced' }, 0)).toBe('Synced');
  expect(describeSync({ ...state, status: 'synced' }, 2)).toBe('2 to check');
  expect(describeSync({ ...state, status: 'sign-in' }, 2)).toBe('Sign in');
});

it.each([[0, 'just now'], [59, '59 min ago'], [60, '1 h ago'], [1_440, '1 day ago'], [4_000, '2 days ago']])('says how long ago: %i minutes', (minutes, text) => {
  expect(describeAge(0, minutes * 60_000)).toBe(text);
});
