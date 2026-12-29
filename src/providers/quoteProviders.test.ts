import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCoin, createInstrument } from '../domain';
import { createCoinbaseQuotes } from './coinbase';
import { createFinnhubQuotes, createFinnhubSearch } from './finnhub';
import { createKrakenQuotes } from './kraken';
import { FakeSocket } from './testing/fakeSocket';

const demo1 = createInstrument('stock', 'DEMO1', '', 'USD');
const demo2 = createInstrument('stock', 'DEMO2', '', 'USD');
const bitcoin = createInstrument('crypto', 'BTC', 'Bitcoin', 'AUD');
const solana = createInstrument('crypto', 'SOL', 'Solana', 'AUD');

const events = { onTrade: vi.fn(), onSnapshot: vi.fn(), onStatus: vi.fn(), onNotCovered: vi.fn(), onKeyRefused: vi.fn() };
const fetchMock = vi.fn();
const reply = (body: unknown, status = 200) => ({ ok: status < 300, status, json: async () => body });

beforeEach(() => {
  vi.useFakeTimers();
  FakeSocket.install();
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
  Object.values(events).forEach((event) => event.mockReset());
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Kraken', () => {
  it('keeps the same coin in two currencies apart', () => {
    const inUsd = createCoin('BTC', 'Bitcoin', 'USD');
    createKrakenQuotes(events).setInstruments([bitcoin, inUsd]);
    FakeSocket.latest().receive({ channel: 'ticker', data: [{ symbol: 'BTC/USD', last: 70_000 }, { symbol: 'BTC/AUD', last: 100_000 }] });
    expect(events.onSnapshot).toHaveBeenCalledWith(inUsd.id, expect.objectContaining({ price: 70_000 }));
    expect(events.onSnapshot).toHaveBeenCalledWith(bitcoin.id, expect.objectContaining({ price: 100_000 }));
  });

  it('subscribes on connecting and only sends changes after that', () => {
    const provider = createKrakenQuotes(events);
    provider.setInstruments([bitcoin]);
    FakeSocket.latest().accept();
    provider.setInstruments([bitcoin, solana]);
    provider.setInstruments([solana]);
    expect(FakeSocket.latest().sent).toEqual([
      { method: 'subscribe', params: { channel: 'ticker', event_trigger: 'bbo', symbol: ['BTC/AUD'] } },
      { method: 'subscribe', params: { channel: 'ticker', event_trigger: 'bbo', symbol: ['SOL/AUD'] } },
      { method: 'unsubscribe', params: { channel: 'ticker', event_trigger: 'bbo', symbol: ['BTC/AUD'] } },
    ]);
  });

  it('subscribes again after a dropped connection', () => {
    createKrakenQuotes(events).setInstruments([bitcoin]);
    FakeSocket.latest().accept();
    FakeSocket.latest().drop();
    vi.advanceTimersByTime(1_000);
    FakeSocket.latest().accept();
    expect(FakeSocket.latest().sent).toHaveLength(1);
  });

  it('takes the price a day ago as the previous close', () => {
    createKrakenQuotes(events).setInstruments([bitcoin]);
    FakeSocket.latest().accept();
    FakeSocket.latest().receive({ channel: 'ticker', type: 'update', data: [{ symbol: 'BTC/AUD', last: 100_500, change: 500 }] });
    expect(events.onSnapshot).toHaveBeenCalledWith(bitcoin.id, { price: 100_500, time: Date.now(), previousClose: 100_000 });
  });

  const priceOf = (ticker: object) => {
    createKrakenQuotes(events).setInstruments([bitcoin]);
    FakeSocket.latest().accept();
    FakeSocket.latest().receive({ channel: 'ticker', data: [{ symbol: 'BTC/AUD', ...ticker }] });
    return events.onSnapshot.mock.lastCall?.[1].price;
  };
  it('uses the middle of the best offers, which moves between trades', () => {
    expect(priceOf({ last: 100_500, bid: 100_000, ask: 100_100 })).toBe(100_050);
  });
  it('uses the last trade when the offers are far apart or missing', () => {
    expect(priceOf({ last: 100_500, bid: 90_000, ask: 110_000 })).toBe(100_500);
    expect(priceOf({ last: 100_500, bid: 0, ask: 100_600 })).toBe(100_500);
  });

  it('hands over a coin it does not offer', () => {
    createKrakenQuotes(events).setInstruments([solana]);
    FakeSocket.latest().accept();
    FakeSocket.latest().receive({ method: 'subscribe', success: false, error: 'Currency pair not supported SOL/AUD', symbol: 'SOL/AUD' });
    expect(events.onNotCovered).toHaveBeenCalledWith(solana.id);
  });
});

describe('Coinbase', () => {
  it('asks for each coin in turn and keeps asking', async () => {
    fetchMock.mockResolvedValue(reply({ data: { amount: '100000.5', base: 'BTC', currency: 'AUD' } }));
    const provider = createCoinbaseQuotes(events);
    provider.setInstruments([bitcoin]);
    await vi.advanceTimersByTimeAsync(0);
    expect(events.onSnapshot).toHaveBeenCalledWith(bitcoin.id, expect.objectContaining({ price: 100_000.5, previousClose: null }));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(fetchMock.mock.calls.length).toBeGreaterThan(1);
    provider.stop();
    const calls = fetchMock.mock.calls.length;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fetchMock.mock.calls).toHaveLength(calls);
  });
});

describe('Finnhub', () => {
  const quote = { c: 101, pc: 99, t: 1_767_000_000, d: 2, dp: 2 };

  it('streams trades and passes on only the newest for each stock', () => {
    fetchMock.mockResolvedValue(reply(quote));
    createFinnhubQuotes('demo-key')(events).setInstruments([demo1]);
    FakeSocket.latest().accept();
    expect(FakeSocket.latest().sent).toEqual([{ type: 'subscribe', symbol: 'DEMO1' }]);
    FakeSocket.latest().receive({ type: 'trade', data: [{ s: 'DEMO1', p: 101, t: 5 }, { s: 'DEMO1', p: 102, t: 6 }, { s: 'OTHER', p: 1, t: 7 }] });
    expect(events.onTrade.mock.calls).toEqual([[demo1.id, { price: 102, time: 6 }]]);
  });

  it('asks for every stock’s previous close, within the free limit', async () => {
    fetchMock.mockResolvedValue(reply(quote));
    createFinnhubQuotes('demo-key')(events).setInstruments([demo1, demo2]);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(events.onSnapshot).toHaveBeenCalledWith(demo1.id, { price: 101, time: 1_767_000_000_000, previousClose: 99 });
    expect(events.onSnapshot).toHaveBeenCalledWith(demo2.id, expect.anything());
    fetchMock.mockClear();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fetchMock.mock.calls.length).toBeLessThanOrEqual(55);
  });

  it('treats an all-zero answer as not covered, not as a price of zero', async () => {
    fetchMock.mockResolvedValue(reply({ c: 0, pc: 0, t: 0, d: null, dp: null }));
    createFinnhubQuotes('demo-key')(events).setInstruments([demo1]);
    await vi.advanceTimersByTimeAsync(0);
    expect(events.onNotCovered).toHaveBeenCalledWith(demo1.id);
    expect(events.onSnapshot).not.toHaveBeenCalled();
  });

  it('reports a refused key and stops asking', async () => {
    fetchMock.mockResolvedValue(reply({}, 401));
    createFinnhubQuotes('bad-key')(events).setInstruments([demo1]);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(events.onKeyRefused).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('Finnhub search', () => {
  it('gives each match with its kind, and asks for US listings only', async () => {
    fetchMock.mockResolvedValue(reply({ result: [{ symbol: 'DEMO1', description: 'DEMO COMPANY ONE', type: 'Common Stock' }, { symbol: 'DEMO2', description: 'DEMO TWO' }, { description: 'NO SYMBOL' }] }));
    expect(await createFinnhubSearch('demo-key').search('Demo & One')).toEqual([
      { symbol: 'DEMO1', name: 'Demo Company One', type: 'Common Stock' }, { symbol: 'DEMO2', name: 'Demo Two', type: '' },
    ]);
    const asked = new URL(String(fetchMock.mock.lastCall?.[0]));
    expect([asked.searchParams.get('q'), asked.searchParams.get('exchange')]).toEqual(['Demo & One', 'US']);
  });
});
