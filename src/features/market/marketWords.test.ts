import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { marketStatus } from '../../domain';
import { marketInWords, marketLabel, timeLeft } from './marketWords';

const zone = process.env['TZ'];
const { toLocaleTimeString, toLocaleDateString } = Date.prototype;
beforeAll(() => {
  process.env['TZ'] = 'Australia/Brisbane';
  vi.spyOn(Date.prototype, 'toLocaleTimeString').mockImplementation(function (this: Date, _, options) { return toLocaleTimeString.call(this, 'en-AU', options).replace(/\s/g, ' '); });
  vi.spyOn(Date.prototype, 'toLocaleDateString').mockImplementation(function (this: Date, _, options) { return toLocaleDateString.call(this, 'en-AU', options); });
});
afterAll(() => {
  vi.restoreAllMocks();
  if (zone === undefined) delete process.env['TZ']; else process.env['TZ'] = zone;
});

it.each([
  ['2027-01-01T12:31:00Z', 'US closed: New Year’s Day, then weekend', 'Opens Monday night, 12:30 am to 7:00 am Tue, in 3 days 1 h', null],
  // Monday evening in Brisbane, then just after midnight, which is still the same night.
  ['2027-01-04T12:20:00Z', 'US market opens tonight', '12:30 am to 7:00 am Tue, in 2 h 10 min', null],
  ['2027-01-04T14:22:00Z', 'US market opens tonight', '12:30 am to 7:00 am Tue, in 8 min', null],
  ['2027-01-04T17:40:00Z', 'US market open', 'Closes 7:00 am, in 3 h 20 min', null],
  ['2027-01-04T21:00:00Z', 'US market opens tonight', '12:30 am to 7:00 am Wed, in 17 h 30 min', null],
  ['2027-07-07T03:00:00Z', 'US market opens tonight', '11:30 pm Wed to 6:00 am Thu, in 10 h 30 min', null],
  ['2027-11-26T15:00:00Z', 'US market open', 'Closes 4:00 am, in 3 h', 'Closes early: the day after Thanksgiving.'],
  ['2027-01-17T02:00:00Z', 'US closed: weekend, then Martin Luther King Jr. Day', 'Opens Tuesday night, 12:30 am to 7:00 am Wed, in 2 days 12 h', null],
])('says it for Brisbane at %s', (iso, title, detail, early) => {
  const now = Date.parse(iso);
  const words = marketInWords(marketStatus(now), now);
  expect({ ...words, detail: words.detail.replaceAll('\u00a0', ' ') }).toEqual({ title, detail, early });
});

it.each([
  ['2027-01-04T17:40:00Z', 'open', 'US Open until 7:00 am'],
  // Tuesday morning: just closed, the last minute of after-hours trading, nothing until early trading at 7 pm, and the last minute of that.
  ['2027-01-04T21:00:00Z', 'after-hours', 'US Closed. After hours trading until 11:00 am'], ['2027-01-05T00:59:00Z', 'after-hours', 'US Closed. After hours trading until 11:00 am'],
  ['2027-01-05T01:00:00Z', 'soon', 'US Opening 12:30 am'], ['2027-01-05T08:59:00Z', 'soon', 'US Opening 12:30 am'],
  ['2027-01-05T09:00:00Z', 'pre-market', 'US Early trading until 12:30 am'], ['2027-01-05T14:29:00Z', 'pre-market', 'US Early trading until 12:30 am'],
  ['2027-01-05T14:30:00Z', 'open', 'US Open until 7:00 am'],
  // The day after Thanksgiving closes early, and so does its after-hours trading.
  ['2027-11-26T17:30:00Z', 'open', 'US Open until 4:00 am'],
  ['2027-11-26T21:59:00Z', 'after-hours', 'US Closed. After hours trading until 8:00 am'], ['2027-11-26T22:00:00Z', 'closed', 'US Closed until Tue 12:30 am'],
  // Once US clocks have changed.
  ['2027-03-15T03:00:00Z', 'soon', 'US Opening 11:30 pm'],
  // New Year's night, Saturday either side of the end of Friday's after-hours trading, and the Monday night of a holiday.
  ['2027-01-01T12:31:00Z', 'closed', 'US Closed until Tue 12:30 am'],
  ['2027-01-09T00:59:00Z', 'after-hours', 'US Closed. After hours trading until 11:00 am'], ['2027-01-09T01:00:00Z', 'closed', 'US Closed until Tue 12:30 am'],
  ['2027-01-18T09:00:00Z', 'closed', 'US Closed until Wed 12:30 am'],
])('labels it for Brisbane at %s: %s, %s', (iso, state, words) => {
  const now = Date.parse(iso);
  const label = marketLabel(marketStatus(now), now);
  expect({ ...label, words: label.words.replaceAll('\u00a0', ' ') }).toEqual({ state, words });
});

it('rounds the time left up, so it never says none', () => {
  expect([timeLeft(1, 0), timeLeft(3_600_000, 0), timeLeft(86_400_000, 0)].map((text) => text.replace('\u00a0', ' '))).toEqual(['1 min', '1 h', '1 day']);
});
