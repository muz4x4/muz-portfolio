import { describe, expect, it } from 'vitest';
import { createCoin, createInstrument, EMPTY_PORTFOLIO, type Portfolio, type Trade } from '../domain';
import type { FileTrade } from './importedRecords';
import { instrumentFromYahoo, listStocks } from './stockNames';

const trade = (stock: string, extra: Partial<FileTrade> = {}): FileTrade => ({
  id: 'ig:1', stock, side: 'buy', units: 100, priceEach: 10, currency: 'USD', totalHome: 1500, date: '2026-01-05', time: 1, reference: '1', ...extra,
});
const noHints = { codes: new Map<string, string>(), yahooTrades: [] };
const tickerOf = (stock: string, hints: Parameters<typeof listStocks>[2] = noHints, extra: Partial<FileTrade> = {}) =>
  listStocks([trade(stock, extra)], EMPTY_PORTFOLIO, hints)[0]?.suggestion?.symbol ?? null;

describe('listStocks', () => {
  it.each([['Apple Inc', 'AAPL'], ['Alphabet Inc - A', 'GOOGL'], ['Alphabet Inc A', 'GOOGL'], ['Berkshire Hathaway Inc - B', 'BRK.B'], ['Demo Fund (DEMF) 5 PERP', 'DEMF']])('guesses %s', (name, ticker) => {
    expect(tickerOf(name)).toBe(ticker);
  });

  it('asks about a name it doesn’t know, and never guesses for another currency', () => {
    expect(tickerOf('Demo Company One')).toBeNull();
    expect(tickerOf('Apple Inc', noHints, { currency: 'CAD' })).toBeNull();
  });

  it('uses the broker’s own code', () => {
    expect(tickerOf('Demo Company One', { ...noHints, codes: new Map([['Demo Company One', 'DEMA']]) })).toBe('DEMA');
  });

  it('marks a broker’s code as something to check, but not a ticker it is sure of', () => {
    const codes = new Map([['Demo Company One', 'DEMA'], ['Apple Inc', 'OLD']]);
    const names = listStocks([trade('Demo Company One'), trade('Apple Inc'), trade('Demo Two', { currency: 'CAD' })], EMPTY_PORTFOLIO, { ...noHints, codes });
    expect(names.map(({ name, isUnsure, isInUsd }) => [name, isUnsure, isInUsd])).toEqual([['Apple Inc', false, true], ['Demo Company One', true, true], ['Demo Two', false, false]]);
  });

  it('learns the ticker from the same trade in a Yahoo file, a day apart', () => {
    const yahoo = (stock: string, extra: Partial<FileTrade> = {}) => trade(stock, { id: 'yahoo:1', date: '2026-01-06', ...extra });
    expect(tickerOf('Demo Company One', { ...noHints, yahooTrades: [yahoo('DEMA'), yahoo('DEMB', { units: 90 })] })).toBe('DEMA');
    expect(tickerOf('Demo Company One', { ...noHints, yahooTrades: [yahoo('DEMA'), yahoo('DEMB')] })).toBeNull();
  });

  it('remembers what the user chose before, and lists what is still held first', () => {
    const chosen = createInstrument('stock', 'DEMZ', 'Demo', 'USD');
    const portfolio: Portfolio = { ...EMPTY_PORTFOLIO, instruments: { [chosen.id]: chosen }, brokerNames: { Zebra: chosen.id } };
    const names = listStocks([trade('Apple Inc'), trade('Apple Inc', { side: 'sell' }), trade('Zebra')], portfolio, noHints);
    expect(names.map(({ name, isKnown, unitsLeft }) => [name, isKnown, unitsLeft])).toEqual([['Zebra', true, 100], ['Apple Inc', false, 0]]);
    expect(names[0]?.suggestion).toBe(chosen);
  });
});

it.each([['BTC-AUD', 'crypto:BTC'], ['BTC-USD', 'crypto:BTC/USD'], ['USDAUD=X', 'currency:USD/AUD'], ['AUDUSD=X', 'currency:AUD/USD'], ['DEM-B', 'stock:DEM.B'], ['DEMO.TO', 'stock:DEMO.TO'], ['DEMO.L', undefined]])('turns Yahoo’s %s into %s', (symbol, id) => {
  expect(instrumentFromYahoo(symbol, EMPTY_PORTFOLIO)?.id).toBe(id);
});

it('finds a coin already held in A$ again, whichever currency Yahoo gives', () => {
  const coin = createCoin('BTC', 'Bitcoin', 'AUD');
  const trade: Trade = { id: 'a', instrumentId: coin.id, side: 'buy', units: 1, priceEach: null, totalHome: 100, date: '2026-01-05', reference: null, source: 'file', enteredAt: 1 };
  const portfolio = { ...EMPTY_PORTFOLIO, instruments: { [coin.id]: coin }, trades: [trade] };
  expect(instrumentFromYahoo('BTC-USD', portfolio)?.id).toBe('crypto:BTC');
  expect(instrumentFromYahoo('ETH-USD', portfolio)?.id).toBe('crypto:ETH/USD');
});
