import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createCoin } from '../domain';
import { createGoldHistory } from './coinbase';

const inUsd = createCoin('XAU', 'Gold', 'USD');
const inHome = createCoin('XAU', 'Gold', 'AUD');
/** A Wednesday, 9am in UTC. */
const NOW = Date.UTC(2026, 0, 14, 9);

/** Each day begins at 4,000 plus its day of the month. The price now is 4,100. */
const fetchMock = vi.fn(async (address: string) => {
  const date = new URL(address).searchParams.get('date');
  const amount = date ? 4_000 + Number(date.slice(8)) : 4_100;
  return { ok: true, status: 200, json: async () => ({ data: { amount: String(amount) } }) };
});

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('gives a day the price at which the next one began, and leaves out weekends and yesterday', async () => {
  const { currency, closes } = await createGoldHistory().daily(inUsd, '2026-01-08');
  expect(currency).toBe('USD');
  expect(closes.map(({ date, close }) => [date, close])).toEqual([['2026-01-08', 4_009], ['2026-01-09', 4_010], ['2026-01-12', 4_013]]);
});

it('downloads the same days once for gold in both currencies', async () => {
  const history = createGoldHistory();
  await Promise.all([history.daily(inUsd, '2026-01-09'), history.daily(inHome, '2026-01-09')]);
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it('fails as a whole when a day can’t be read, so no gap is ever stored', async () => {
  fetchMock.mockResolvedValueOnce({ ok: false, status: 429, json: async () => ({ data: { amount: '' } }) });
  await expect(createGoldHistory().daily(inUsd, '2026-01-08')).rejects.toMatchObject({ reason: 'too-many-requests' });
});

it('leaves out days when the source was stuck on one price', async () => {
  fetchMock.mockImplementation(async (address: string) => {
    const day = Number(new URL(address).searchParams.get('date')?.slice(8));
    return { ok: true, status: 200, json: async () => ({ data: { amount: String(day >= 3 && day <= 9 ? 4_500 : 4_000 + day) } }) };
  });
  const { closes } = await createGoldHistory().daily(inUsd, '2026-01-01');
  expect(closes.map(({ date }) => date)).toEqual(['2026-01-01', '2026-01-02', '2026-01-09', '2026-01-12']);
});

it('has no prices within a day, and one for each day of a week', async () => {
  const history = createGoldHistory();
  await expect(history.intraday(inUsd, 'hours')).rejects.toMatchObject({ reason: 'not-covered' });
  const { points } = await history.intraday(inUsd, 5);
  expect(points.map(({ time }) => new Date(time).toISOString().slice(0, 10))).toEqual(['2026-01-07', '2026-01-08', '2026-01-09', '2026-01-10', '2026-01-11', '2026-01-12', '2026-01-13']);
});
