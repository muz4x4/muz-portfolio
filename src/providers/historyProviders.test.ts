import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createInstrument } from '../domain';
import { createFrankfurter } from './frankfurter';
import { realProviders } from './providerConfig';
import { createTwelveData } from './twelveData';

const stock = createInstrument('stock', 'DEMO1', '', 'USD');
const coin = createInstrument('crypto', 'BTC', 'Bitcoin', 'AUD');
const fetchMock = vi.fn();
const reply = (body: unknown, status = 200) => ({ ok: status < 300, status, json: async () => body });
const asked = () => new URL(String(fetchMock.mock.lastCall?.[0]));

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => void vi.unstubAllGlobals());

describe('Twelve Data', () => {
  it('returns daily closes oldest first', async () => {
    fetchMock.mockResolvedValue(reply({ status: 'ok', values: [{ datetime: '2026-01-06', open: '12.1', high: '13', low: '11.9', close: '12.5', volume: '900' }, { datetime: '2026-01-05', close: '12' }] }));
    const series = await createTwelveData('demo-key').daily(stock, '2026-01-05');
    expect(series).toEqual({ currency: 'USD', closes: [{ date: '2026-01-05', close: 12, volume: null }, { date: '2026-01-06', open: 12.1, high: 13, low: 11.9, close: 12.5, volume: 900 }] });
    expect(asked().searchParams.get('start_date')).toBe('2026-01-05');
  });

  it('asks for coins in US dollars, which the free plan is sure to have', async () => {
    fetchMock.mockResolvedValue(reply({ status: 'ok', values: [] }));
    expect((await createTwelveData('demo-key').daily(coin, null)).currency).toBe('USD');
    expect(asked().searchParams.get('symbol')).toBe('BTC/USD');
  });

  it('reads times as UTC', async () => {
    fetchMock.mockResolvedValue(reply({ status: 'ok', values: [{ datetime: '2026-01-05 14:35:00', close: '10', volume: '70' }, { datetime: '2026-01-05 14:40:00', close: '11' }] }));
    const { points } = await createTwelveData('demo-key').intraday(stock, 5);
    expect(points).toEqual([{ time: Date.parse('2026-01-05T14:35:00Z'), price: 10, volume: 70 }, { time: Date.parse('2026-01-05T14:40:00Z'), price: 11 }]);
    expect(asked().searchParams.get('timezone')).toBe('UTC');
  });

  it.each([[401, 'key-refused'], [429, 'too-many-requests'], [404, 'not-covered'], [403, 'not-covered'], [500, 'unreachable']])(
    'finds error %i inside a successful reply',
    async (code, reason) => {
      fetchMock.mockResolvedValue(reply({ status: 'error', code, message: 'no' }));
      await expect(createTwelveData('demo-key').daily(stock, null)).rejects.toMatchObject({ reason });
    },
  );

  it('gives a rate either way round', async () => {
    fetchMock.mockResolvedValue(reply({ price: '0.8' }));
    expect((await createTwelveData('demo-key').latest('USD', 'AUD')).rate).toBe(1.25);
    expect(asked().searchParams.get('symbol')).toBe('AUD/USD');
  });

  it('never puts the key in an error', async () => {
    fetchMock.mockRejectedValue(new TypeError('failed: https://demo.invalid?apikey=demo-key'));
    await expect(createTwelveData('demo-key').daily(stock, null)).rejects.toThrow(/^unreachable$/);
  });
});

describe('coins within the day', () => {
  /** The latest bars, oldest first, as Kraken sends them: time in seconds, open, high, low, close and more. */
  const bars = (...rows: [number, string][]) => reply({ error: [], result: { XDEMOZUSD: rows.map(([time, close]) => [time, '1', '1', '1', close, '1', '1', 1]), last: 9 } });
  const history = () => realProviders({ finnhub: null, twelveData: 'demo-key', modelingPrep: null }).history;
  const hosts = () => fetchMock.mock.calls.map(([address]) => new URL(String(address)).host);

  it('come from Kraken, finer where it has them, without using up Twelve Data', async () => {
    fetchMock.mockImplementation(async (address: string) => (address.endsWith('interval=15') ? bars([900, '10'], [1800, '11'], [2700, '12']) : bars([1800, '20'], [2100, '21'])));
    const prices = await history()?.intraday(coin, 5);
    expect(prices).toEqual({ currency: 'USD', points: [{ time: 900_000, price: 10 }, { time: 1_800_000, price: 20 }, { time: 2_100_000, price: 21 }] });
    expect(new Set(hosts())).toEqual(new Set(['api.kraken.com']));
  });

  it('come from Twelve Data when Kraken lacks the coin', async () => {
    fetchMock.mockImplementation(async (address: string) => (address.includes('kraken') ? reply({ error: ['EQuery:Unknown asset pair'] }) : reply({ status: 'ok', values: [{ datetime: '2026-01-05 14:35:00', close: '10' }] })));
    expect((await history()?.intraday(coin, 5))?.points).toEqual([{ time: Date.parse('2026-01-05T14:35:00Z'), price: 10 }]);
  });
});

describe('Frankfurter', () => {
  it('returns the latest daily rate with its date', async () => {
    fetchMock.mockResolvedValue(reply({ base: 'USD', date: '2026-01-05', rates: { AUD: 1.5 } }));
    expect(await createFrankfurter().latest('USD', 'AUD')).toEqual({ rate: 1.5, time: Date.parse('2026-01-05T15:00:00Z') });
  });
  it('returns past rates in order', async () => {
    fetchMock.mockResolvedValue(reply({ rates: { '2026-01-06': { AUD: 1.6 }, '2026-01-05': { AUD: 1.5 } } }));
    expect((await createFrankfurter().daily('USD', 'AUD', '2026-01-05')).closes).toEqual([{ date: '2026-01-05', close: 1.5 }, { date: '2026-01-06', close: 1.6 }]);
  });
});
