import { expect, it } from 'vitest';
import { changeFromStart } from './changeFromStart';

it('gives the change from the start, with its direction', () => {
  expect(changeFromStart(110, 100)).toBe('+10.0%');
  expect(changeFromStart(95, 100)).toBe('−5.0%');
  expect(changeFromStart(100, 100)).toBe('0.0%');
});

it('says nothing without a start to measure from', () => {
  expect(changeFromStart(110, undefined)).toBe('');
  expect(changeFromStart(110, 0)).toBe('');
});
