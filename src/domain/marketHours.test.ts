import { describe, expect, it } from 'vitest';
import { exchangeDate, exchangeTime, lastRegularMoment, sessionAt } from './marketHours';

const at = (iso: string) => Date.parse(iso);

describe('sessionAt', () => {
  it.each([
    // New York is 5 hours behind UTC in winter...
    ['2026-01-05T14:29:00Z', 'pre-market'],
    ['2026-01-05T14:30:00Z', 'regular'],
    ['2026-01-05T20:59:00Z', 'regular'],
    ['2026-01-05T21:00:00Z', 'after-hours'],
    ['2026-01-06T01:00:00Z', 'overnight'],
    ['2026-01-06T08:59:00Z', 'overnight'],
    ['2026-01-06T09:00:00Z', 'pre-market'],
    // ...and 4 hours behind in summer.
    ['2026-07-06T13:30:00Z', 'regular'],
    ['2026-07-06T20:00:00Z', 'after-hours'],
    // The weekend runs from Friday 8pm to Sunday 8pm.
    ['2026-01-10T00:59:00Z', 'after-hours'],
    ['2026-01-10T01:00:00Z', 'closed'],
    ['2026-01-10T15:00:00Z', 'closed'],
    ['2026-01-12T00:59:00Z', 'closed'],
    ['2026-01-12T01:00:00Z', 'overnight'],
  ])('%s is %s', (iso, session) => {
    expect(sessionAt(at(iso))).toBe(session);
  });
});

describe('exchange dates and times', () => {
  it('gives the date in New York, not on the device', () => {
    expect(exchangeDate(at('2026-01-06T02:00:00Z'))).toBe('2026-01-05');
  });
  it('turns a New York time into a moment, across daylight saving', () => {
    expect(exchangeTime('2026-01-05', 9, 30)).toBe(at('2026-01-05T14:30:00Z'));
    expect(exchangeTime('2026-07-06', 9, 30)).toBe(at('2026-07-06T13:30:00Z'));
  });
});

it.each([
  ['during the session', '2026-01-08T18:00:00Z', '2026-01-08T18:00:00Z'],
  ['in the evening', '2026-01-08T23:00:00Z', '2026-01-08T21:00:00Z'],
  ['before the next opening', '2026-01-09T14:00:00Z', '2026-01-08T21:00:00Z'],
  ['on a Sunday', '2026-01-11T12:00:00Z', '2026-01-09T21:00:00Z'],
  ['in summer', '2026-07-01T23:00:00Z', '2026-07-01T20:00:00Z'],
])('knows when the main session was last open: %s', (_, now, expected) => {
  expect(new Date(lastRegularMoment(Date.parse(now))).toISOString().slice(0, 19)).toBe(expected.slice(0, 19));
});
