import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createIndicator, createInstrument, type DailySeries } from '../domain';
import { ProviderError, type HistoryProvider } from '../providers';
import { createMemoryHistoryCache, type HistoryCache } from '../storage';
import { createPriceHistory } from './priceHistory';

const stock = createInstrument('stock', 'DEMO1', '', 'USD');
const series = (...closes: [string, number][]): DailySeries => ({ currency: 'USD', closes: closes.map(([date, close]) => ({ date, close, volume: 100 })) });
const stored = series(['2026-01-02', 10], ['2026-01-05', 11], ['2026-01-06', 12]);
const now = () => new Date(2026, 0, 8, 12).getTime();

let cache: HistoryCache;
const daily = vi.fn<HistoryProvider['daily']>();
const intraday = vi.fn<HistoryProvider['intraday']>();
const provider: HistoryProvider = { daily, intraday };
const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  cache = createMemoryHistoryCache();
  daily.mockReset();
  intraday.mockReset();
});

describe('price history', () => {
  it('asks only their own source for indicators, and never for prices within the day', async () => {
    const index = createIndicator('DEMO500');
    const indexes: HistoryProvider = { daily: vi.fn().mockResolvedValue(stored), intraday: vi.fn() };
    const history = createPriceHistory(provider, cache, now, indexes);
    history.request([index]);
    await history.fetchAhead([index], 0);
    await settled();
    expect(indexes.daily).toHaveBeenCalledWith(index, null);
    expect(history.series.get(index.id)).toEqual(stored);
    createPriceHistory(provider, createMemoryHistoryCache(), now).request([index]);
    await settled();
    for (const ask of [daily, intraday, indexes.intraday]) expect(ask).not.toHaveBeenCalled();
  });

  it('downloads everything the first time and keeps it', async () => {
    daily.mockResolvedValue(stored);
    const history = createPriceHistory(provider, cache, now);
    history.request([stock]);
    await settled();
    expect(daily).toHaveBeenCalledWith(stock, null);
    expect(history.series.get(stock.id)).toEqual(stored);
    expect((await cache.getSeries(stock.id))?.checkedOn).toBe('2026-01-08');
  });

  it('downloads only the newest days after that, once a day', async () => {
    await cache.putSeries(stock.id, { series: stored, checkedOn: '2026-01-07' });
    daily.mockResolvedValue(series(['2026-01-06', 12.1], ['2026-01-07', 13]));
    const history = createPriceHistory(provider, cache, now);
    history.request([stock]);
    history.request([stock]);
    await settled();
    expect(daily).toHaveBeenCalledTimes(1);
    expect(daily).toHaveBeenCalledWith(stock, '2026-01-02');
    expect(history.series.get(stock.id)?.closes.map((c) => c.close)).toEqual([10, 11, 12.1, 13]);
  });

  it('downloads everything again after a share split', async () => {
    await cache.putSeries(stock.id, { series: stored, checkedOn: '2026-01-07' });
    const restated = series(['2026-01-02', 5], ['2026-01-05', 5.5], ['2026-01-06', 6], ['2026-01-07', 6.5]);
    daily.mockResolvedValue(restated);
    const history = createPriceHistory(provider, cache, now);
    history.request([stock]);
    await settled();
    expect(daily).toHaveBeenLastCalledWith(stock, null);
    expect(history.series.get(stock.id)).toEqual(restated);
  });

  it('downloads everything once more to add the volumes an earlier version left out', async () => {
    const withoutVolumes = { ...stored, closes: stored.closes.map(({ date, close }) => ({ date, close })) };
    await cache.putSeries(stock.id, { series: withoutVolumes, checkedOn: '2026-01-07' });
    daily.mockResolvedValue({ ...stored, closes: stored.closes.map((entry) => ({ ...entry, volume: null })) });
    const history = createPriceHistory(provider, cache, now);
    history.request([stock]);
    await settled();
    expect(daily.mock.calls).toEqual([[stock, null]]);
    // The provider had none to give, which is an answer too.
    createPriceHistory(provider, cache, () => now() + 86_400_000).request([stock]);
    await settled();
    expect(daily).toHaveBeenLastCalledWith(stock, '2026-01-02');
  });

  it('still shows stored history when the download fails, and tries again later', async () => {
    await cache.putSeries(stock.id, { series: stored, checkedOn: '2026-01-07' });
    daily.mockRejectedValue(new ProviderError('unreachable'));
    const history = createPriceHistory(provider, cache, now);
    history.request([stock]);
    await settled();
    expect(history.series.get(stock.id)).toEqual(stored);
    history.request([stock]);
    await settled();
    expect(daily).toHaveBeenCalledTimes(2);
  });

  it('does not keep asking for a stock the provider lacks', async () => {
    daily.mockRejectedValue(new ProviderError('not-covered'));
    const history = createPriceHistory(provider, cache, now);
    history.request([stock]);
    await settled();
    history.request([stock]);
    await settled();
    expect(daily).toHaveBeenCalledTimes(1);
    expect(history.problem.get()).toBeNull();
  });

  it('reports a refused key', async () => {
    daily.mockRejectedValue(new ProviderError('key-refused'));
    const history = createPriceHistory(provider, cache, now);
    history.request([stock]);
    await settled();
    expect(history.problem.get()).toBe('key-refused');
  });
});

describe('prices within the day', () => {
  /** 8 January 2026 was a Thursday. The main session in New York ran from 14:30 to 21:00 in UTC. */
  const at = (time: string) => Date.parse(`2026-01-${time}:00Z`);
  const MINUTE = 60_000;
  const answer = (price: number) => ({ currency: 'USD' as const, points: [{ time: at('08T20:55'), price }] });
  const other = createInstrument('stock', 'DEMO2', '', 'USD');
  const coin = createInstrument('crypto', 'DEMO', '', 'USD');
  let time: number;
  const open = () => createPriceHistory(provider, cache, () => time);

  beforeEach(() => {
    time = at('08T18:00');
    intraday.mockResolvedValue(answer(10));
  });

  it('are used again after reopening the app, without a download', async () => {
    await open().intraday(stock, 5);
    time += 2 * MINUTE;
    expect((await open().intraday(stock, 5)).points).toEqual(answer(10).points);
    expect(intraday).toHaveBeenCalledTimes(1);
    time += 5 * MINUTE;
    await open().intraday(stock, 5);
    expect(intraday).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['a stock saved after the close, the same night', stock, '08T21:20', '09T10:00', 1],
    ['a stock saved after Friday’s close, on Sunday', stock, '09T21:20', '11T10:00', 1],
    ['a stock saved just before the close', stock, '08T20:50', '09T10:00', 2],
    ['a stock saved before the latest session', stock, '08T21:20', '09T15:00', 2],
    ['a coin, which never closes', coin, '08T21:20', '09T10:00', 2],
  ])('%s', async (_, instrument, savedAt, openedAt, downloads) => {
    time = at(savedAt);
    await open().intraday(instrument, 5);
    time = at(openedAt);
    await open().intraday(instrument, 5);
    expect(intraday).toHaveBeenCalledTimes(downloads);
  });

  it('downloads again what an earlier version saved, and shows it meanwhile', async () => {
    await cache.putIntraday(stock.id, 5, answer(9));
    const history = open();
    expect(await history.savedIntraday(stock, 5)).toEqual(answer(9));
    expect((await history.intraday(stock, 5)).points[0]?.price).toBe(10);
  });

  it('gives saved prices, still marked old, when a download fails', async () => {
    await open().intraday(stock, 5);
    time += 60 * MINUTE;
    intraday.mockRejectedValue(new ProviderError('unreachable'));
    const history = open();
    const saved = await history.intraday(stock, 5);
    expect(saved.points).toEqual(answer(10).points);
    expect(history.isFresh(stock, saved)).toBe(false);
    await expect(history.intraday(other, 5)).rejects.toThrow('unreachable');
  });

  it('never replaces saved prices with none', async () => {
    await open().intraday(stock, 5);
    time += 60 * MINUTE;
    intraday.mockResolvedValue({ currency: 'USD', points: [] });
    expect((await open().intraday(stock, 5)).points).toEqual(answer(10).points);
  });

  it('remembers for a while that the provider lacks a stock', async () => {
    intraday.mockRejectedValue(new ProviderError('not-covered'));
    expect((await open().intraday(stock, 5)).points).toEqual([]);
    await open().intraday(stock, 5);
    expect(intraday).toHaveBeenCalledTimes(1);
    time += 31 * MINUTE;
    await open().intraday(stock, 5);
    expect(intraday).toHaveBeenCalledTimes(2);
  });

  it('are fetched ahead of daily prices, one at a time, and only where out of date', async () => {
    await open().intraday(other, 5);
    const order: string[] = [];
    intraday.mockImplementation(async ({ symbol }) => { order.push(`${symbol} day`); return answer(11); });
    daily.mockImplementation(async ({ symbol }) => { order.push(`${symbol} years`); return stored; });
    const history = open();
    void history.fetchAhead([stock, other, coin], 30 * MINUTE);
    history.request([stock]);
    await settled();
    expect(order).toEqual(['DEMO1 day', 'DEMO day', 'DEMO1 years']);
  });

  it('go to the front, without a second download, once their stock is opened', async () => {
    let arrive: () => void = () => undefined;
    const arrived = new Promise<void>((resolve) => { arrive = resolve; });
    intraday.mockImplementation(async () => { await arrived; return answer(12); });
    const history = open();
    void history.fetchAhead([stock], 30 * MINUTE);
    await settled();
    expect(intraday.mock.calls[0]?.[2]?.urgency).toBe('last');
    const shown = history.intraday(stock, 5);
    await settled();
    expect(intraday.mock.calls[0]?.[2]?.urgency).toBe('now');
    arrive();
    expect((await shown).points[0]?.price).toBe(12);
    expect(intraday).toHaveBeenCalledTimes(1);
  });

  it('wait a minute and carry on when the plan’s requests are used up', async () => {
    vi.useFakeTimers();
    intraday.mockRejectedValueOnce(new ProviderError('too-many-requests'));
    void open().fetchAhead([stock, other], 30 * MINUTE);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(intraday).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(61_000);
    expect(intraday.mock.calls.map(([{ symbol }]) => symbol)).toEqual(['DEMO1', 'DEMO1', 'DEMO2']);
    vi.useRealTimers();
  });

  it('don’t hold up daily prices when they can’t be fetched', async () => {
    intraday.mockRejectedValue(new ProviderError('unreachable'));
    daily.mockResolvedValue(stored);
    const history = open();
    void history.fetchAhead([stock, other], 30 * MINUTE);
    history.request([stock]);
    await settled();
    expect(intraday).toHaveBeenCalledTimes(1);
    expect(daily).toHaveBeenCalledTimes(1);
  });
});
