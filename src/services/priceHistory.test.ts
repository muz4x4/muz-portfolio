import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createInstrument, type DailySeries } from '../domain';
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

  it('shows the last intraday prices when offline, even after reopening the app', async () => {
    const prices = { currency: 'USD' as const, points: [{ time: 1, price: 10 }, { time: 2, price: 11 }] };
    intraday.mockResolvedValueOnce(prices);
    await createPriceHistory(provider, cache, now).intraday(stock, 1);
    intraday.mockRejectedValue(new ProviderError('unreachable'));
    const reopened = createPriceHistory(provider, cache, now);
    expect(await reopened.intraday(stock, 1)).toEqual(prices);
    await expect(reopened.intraday(stock, 5)).rejects.toThrow('unreachable');
    await reopened.intraday(stock, 1);
    expect(intraday).toHaveBeenCalledTimes(4); // A stored answer never stops the next try.
  });

  it('reports a refused key', async () => {
    daily.mockRejectedValue(new ProviderError('key-refused'));
    const history = createPriceHistory(provider, cache, now);
    history.request([stock]);
    await settled();
    expect(history.problem.get()).toBe('key-refused');
  });
});
