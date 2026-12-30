import { expect, it } from 'vitest';
import { addDays, isWeekend } from './dates';
import { findBigMoves } from './settling';

/** Forty calm trading days that end on Wednesday 10 June 2026, then the closes given. */
function daysOf(...closes: number[]) {
  const dates: string[] = [];
  for (let date = '2026-06-10'; dates.length < 40; date = addDays(date, -1)) if (!isWeekend(date)) dates.unshift(date);
  const days = dates.map((date, index) => ({ date, close: 100 + (index % 2) }));
  let date = '2026-06-10';
  for (const close of closes) {
    do date = addDays(date, 1); while (isWeekend(date));
    days.push({ date, close });
  }
  return days;
}

it('waits two trading days after a big drop or jump, not counting the weekend', () => {
  const fell = daysOf(92);
  expect(findBigMoves(fell, '2026-06-11')).toMatchObject({ jump: null, drop: { date: '2026-06-11', clearOn: '2026-06-15' } });
  expect(findBigMoves(fell, '2026-06-11').drop?.percent).toBeCloseTo(-8.9, 1);
  expect(findBigMoves(fell, '2026-06-14').drop).not.toBeNull();
  expect(findBigMoves(fell, '2026-06-15').drop).toBeNull();
  expect(findBigMoves(daysOf(110), '2026-06-12')).toMatchObject({ drop: null, jump: { clearOn: '2026-06-15' } });
});

it('starts again from a second big drop', () => {
  expect(findBigMoves(daysOf(92, 84), '2026-06-15').drop).toMatchObject({ date: '2026-06-12', clearOn: '2026-06-16' });
});

it('ignores a move that is small, or usual for that share', () => {
  expect(findBigMoves(daysOf(98.5), '2026-06-11')).toEqual({ drop: null, jump: null });
  const wild = daysOf(94).map((day, index, all) => (index < all.length - 1 ? { ...day, close: 100 + (index % 2) * 6 } : day));
  expect(findBigMoves(wild, '2026-06-11')).toEqual({ drop: null, jump: null });
});

it('says nothing without enough days to know what is usual', () => {
  expect(findBigMoves(daysOf(80).slice(-10), '2026-06-11')).toEqual({ drop: null, jump: null });
  expect(findBigMoves([], '2026-06-11')).toEqual({ drop: null, jump: null });
});
