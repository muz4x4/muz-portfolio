import { describe, expect, it } from 'vitest';
import {
  emptyMovementEntry, isCashSetAfter, movementEntryOf, needsDirection, readMovementEntry, withKind, type MovementEntry,
} from './movementEntry';
import { EMPTY_PORTFOLIO, setCash } from './portfolio';
import type { Movement } from './types';

const today = '2026-01-30';
const entry: MovementEntry = { ...emptyMovementEntry('money-out', today), amount: '$2,000.50', date: '2026-01-24', note: ' January ' };
const movement: Movement = {
  id: 'a', kind: 'dividend', amount: -20, date: '2026-01-24', note: null, reference: 'DEMO-001', source: 'file', enteredAt: 1,
};

describe('readMovementEntry', () => {
  it('stores money out below zero', () => {
    expect(readMovementEntry(entry, today)).toEqual({
      ok: true, values: { kind: 'money-out', amount: -2000.5, date: '2026-01-24', note: 'January' },
    });
  });

  it.each(['money-in', 'dividend'] as const)('stores %s above zero', (kind) => {
    expect(readMovementEntry(withKind(entry, kind), today)).toMatchObject({ values: { kind, amount: 2000.5 } });
  });

  it('lets the user say which way anything else went', () => {
    const other = withKind(entry, 'other');
    expect(readMovementEntry({ ...other, direction: 'added' }, today)).toMatchObject({ values: { amount: 2000.5 } });
    expect(readMovementEntry({ ...other, direction: 'taken' }, today)).toMatchObject({ values: { amount: -2000.5 } });
  });

  it.each(['', '0', '-5', 'abc'])('rejects an amount of "%s"', (amount) => {
    expect(readMovementEntry({ ...entry, amount }, today)).toMatchObject({ ok: false, problems: { amount: expect.any(String) } });
  });

  it('rejects a date in the future, or none', () => {
    expect(readMovementEntry({ ...entry, date: '2026-01-31' }, today)).toMatchObject({ problems: { date: expect.stringContaining('future') } });
    expect(readMovementEntry({ ...entry, date: '' }, today)).toMatchObject({ problems: { date: 'Pick a date.' } });
  });
});

describe('editing a saved movement', () => {
  it('changes nothing when saved as it was, even with an unusual direction', () => {
    const { kind, amount, date, note } = movement;
    expect(readMovementEntry(movementEntryOf(movement), today)).toEqual({ ok: true, values: { kind, amount, date, note } });
  });

  it('asks for the direction only when the kind doesn’t settle it', () => {
    expect(needsDirection(entry)).toBe(false);
    expect(needsDirection(withKind(entry, 'other'))).toBe(true);
    expect(needsDirection(movementEntryOf(movement))).toBe(true);
  });
});

describe('isCashSetAfter', () => {
  const portfolio = setCash(EMPTY_PORTFOLIO, { id: 'c', balance: 1, enteredAt: new Date(2026, 0, 20, 9).getTime(), note: null });
  it.each([['2026-01-19', true], ['2026-01-20', false], ['2026-01-21', false]])('%s: %s', (date, expected) => {
    expect(isCashSetAfter(portfolio, date)).toBe(expected);
  });
  it('is false when no cash was entered', () => {
    expect(isCashSetAfter(EMPTY_PORTFOLIO, '2026-01-19')).toBe(false);
  });
});
