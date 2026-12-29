import { expect, it } from 'vitest';
import { daysOf, placeOf, suggestTimes, timesInWords } from './insightsSchedule';

const january = Date.parse('2026-01-14T00:00:00Z');
const july = Date.parse('2026-07-15T00:00:00Z');

it('suggests a time while the US market is open and one after it closes, all year', () => {
  for (const now of [january, july]) {
    expect(suggestTimes('Australia/Brisbane', now)).toEqual(['04:15', '07:15']);
    // Sydney's clocks and New York's move opposite ways.
    expect(suggestTimes('Australia/Sydney', now)).toEqual(['05:15', '08:15']);
    expect(suggestTimes('Europe/London', now)).toEqual(['18:15', '21:15']);
    expect(suggestTimes('America/New_York', now)).toEqual(['13:15', '16:15']);
    // The latest close there is midnight.
    expect(suggestTimes('Asia/Riyadh', now)).toEqual(['21:15', '00:15']);
  }
});

it('runs on the days that follow a US session', () => {
  const days = (zone: string, times: string[]) => [january, july].map((now) => daysOf({ zone, times }, now));
  expect(days('Australia/Brisbane', ['04:15', '07:15'])).toEqual(['from Tuesday to Saturday', 'from Tuesday to Saturday']);
  expect(days('Australia/Brisbane', ['20:00'])).toEqual(['from Tuesday to Saturday', 'from Tuesday to Saturday']);
  expect(days('Europe/London', ['18:15', '21:15'])).toEqual(['from Monday to Friday', 'from Monday to Friday']);
  // One is before midnight and one is after.
  expect(days('Asia/Riyadh', ['21:15', '00:15'])).toEqual(['from Monday to Saturday', 'from Monday to Saturday']);
});

it('says times and places in words', () => {
  expect(timesInWords(['04:15', '12:05'])).toBe('4:15 am and 12:05 pm');
  expect(timesInWords(['00:15'])).toBe('12:15 am');
  expect(placeOf('America/New_York')).toBe('New York');
});
