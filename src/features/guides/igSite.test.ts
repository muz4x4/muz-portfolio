import { expect, it } from 'vitest';
import { igDate } from './igSite';

it('writes a date as IG does, whatever the device’s own style', () => {
  expect(igDate('2026-01-03')).toBe('03/01/2026');
});
