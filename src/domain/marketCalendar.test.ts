import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { hoursWarning, keyDatesAhead, marketStatus, momentOf, nextClockChange, nightOf, specialDays } from './marketCalendar';
import type { KeyDate } from './trends';

const at = (iso: string) => Date.parse(iso);

/** As the exchange published them: 2026 to 2028 in its release of 23 December 2025, and 2029 on its own page, read 1 January 2027. */
const PUBLISHED: Record<string, { closed: string; early: string }> = {
  2026: { closed: '01-01 01-19 02-16 04-03 05-25 06-19 07-03 09-07 11-26 12-25', early: '11-27 12-24' },
  2027: { closed: '01-01 01-18 02-15 03-26 05-31 06-18 07-05 09-06 11-25 12-24', early: '11-26' },
  2028: { closed: '01-17 02-21 04-14 05-29 06-19 07-04 09-04 11-23 12-25', early: '07-03 11-24' },
  2029: { closed: '01-01 01-15 02-19 03-30 05-28 06-19 07-04 09-03 11-22 12-25', early: '07-03 11-23 12-24' },
};

it.each(Object.entries(PUBLISHED))('works out the days the exchange published for %s', (year, { closed, early }) => {
  const days = specialDays(at(`${year}-01-01T12:00:00Z`), 20).filter(({ date }) => date.startsWith(year));
  const inYear = (isEarly: boolean) => days.filter(({ closes }) => (closes !== null) === isEarly).map(({ date }) => date.slice(5)).join(' ');
  expect([inYear(false), inYear(true)]).toEqual([closed, early]);
});

it('never runs out', () => {
  expect(specialDays(at('2049-12-30T12:00:00Z'), 12)).toHaveLength(12);
  // Easter at its latest, in 2038, is 25 April.
  expect(specialDays(at('2038-04-01T12:00:00Z'), 1)[0]).toMatchObject({ date: '2038-04-23', name: 'Good Friday' });
});

describe('marketStatus', () => {
  const show = (iso: string) => {
    const { isOpen, day, closedFor } = marketStatus(at(iso));
    return [isOpen, new Date(day.opens).toISOString().slice(0, 16), new Date(day.closes).toISOString().slice(11, 16), closedFor.join(', ')];
  };
  it.each([
    ['a holiday before a weekend', '2027-01-01T12:31:00Z', [false, '2027-01-04T14:30', '21:00', 'New Year’s Day, weekend']],
    ['the evening before it', '2026-12-31T21:00:00Z', [false, '2027-01-04T14:30', '21:00', 'New Year’s Day, weekend']],
    ['a weekend before a holiday', '2027-01-16T12:00:00Z', [false, '2027-01-19T14:30', '21:00', 'weekend, Martin Luther King Jr. Day']],
    ['an ordinary night', '2027-01-05T22:00:00Z', [false, '2027-01-06T14:30', '21:00', '']],
    ['the moment it opens', '2027-01-05T14:30:00Z', [true, '2027-01-05T14:30', '21:00', '']],
    ['a minute before it closes', '2027-01-05T20:59:00Z', [true, '2027-01-05T14:30', '21:00', '']],
    ['summer time', '2027-07-06T14:00:00Z', [true, '2027-07-06T13:30', '20:00', '']],
    ['an early close', '2027-11-26T17:59:00Z', [true, '2027-11-26T14:30', '18:00', '']],
    ['after an early close', '2027-11-26T18:00:00Z', [false, '2027-11-29T14:30', '21:00', 'weekend']],
  ])('on %s', (_, iso, expected) => expect(show(iso)).toEqual(expected));
});

describe('in Brisbane', () => {
  const zone = process.env['TZ'];
  beforeEach(() => { process.env['TZ'] = 'Australia/Brisbane'; });
  afterEach(() => { if (zone === undefined) delete process.env['TZ']; else process.env['TZ'] = zone; });

  it('finds the day the hours move, when US clocks change', () => {
    const change = nextClockChange(at('2027-01-01T12:00:00Z'));
    expect(change && new Date(change.opens).toISOString()).toBe('2027-03-15T13:30:00.000Z');
  });
  it('counts the small hours as the night before', () => {
    expect(nightOf(at('2027-01-05T14:30:00Z'))).toBe('2027-01-05');
    expect(nightOf(at('2027-07-06T13:30:00Z'))).toBe('2027-07-06');
    expect(nightOf(at('2027-01-05T02:00:00Z'))).toBeNull();
  });
});

describe('key dates', () => {
  const date = (day: string, kind: KeyDate['kind'], time: string | null = null): KeyDate => ({ date: day, time, kind, title: `${kind} ${day}`, more: 'More.', link: null });
  const now = at('2027-01-13T14:00:00Z');

  it('turns New York’s time into a moment, across daylight saving', () => {
    expect([momentOf(date('2027-01-27', 'economy', '14:00')), momentOf(date('2027-07-28', 'economy', '14:00')), momentOf(date('2027-01-27', 'economy'))]).toEqual([at('2027-01-27T19:00:00Z'), at('2027-07-28T18:00:00Z'), null]);
  });
  it('keeps those still to come, in order, without hours the app already knows', () => {
    const dates = [date('2027-01-27', 'economy', '14:00'), date('2027-01-13', 'economy', '08:30'), date('2027-01-13', 'shares'), date('2027-01-18', 'hours'), date('2027-01-20', 'hours'), date('2027-01-12', 'shares')];
    expect(keyDatesAhead(dates, now).map(({ title }) => title)).toEqual(['shares 2027-01-13', 'hours 2027-01-20', 'economy 2027-01-27']);
  });
  it('warns about the session it names, and leaves the usual hours alone', () => {
    const { day, isOpen } = marketStatus(at('2027-01-20T12:00:00Z'));
    expect([hoursWarning([date('2027-01-20', 'economy'), date('2027-01-20', 'hours')], day)?.kind, hoursWarning([date('2027-01-21', 'hours')], day), isOpen]).toEqual(['hours', null, false]);
  });
});
