import { isIndicator, type DailyClose, type Instrument } from '../domain';
import { asList, asPrice, getJson } from './http';
import { pollInTurn } from './pollInTurn';
import { ProviderError, type HistoryProvider, type IndicatorCheck, type QuoteProviderFactory } from './provider';

/**
 * Financial Modeling Prep, for market indexes only: their level, and their closes for five years.
 * The free plan allows 250 requests a day over all of the user's devices, and has no levels within the day.
 */
const REST = 'https://financialmodelingprep.com/stable';
const FIRST_ROUND_GAP = 1_000;
/** Between any two requests after that. A device left on all day then asks 72 times, which leaves room for others. */
const CALM_GAP = 20 * 60_000;
const RETRY_GAP = 60_000;
/** Opening the app again sooner than this asks nothing new. */
const FRESH_FOR = 20 * 60_000;

const TEST_INDEX = '^GSPC';

async function ask(key: string, path: string, parameters: Record<string, string>): Promise<Record<string, unknown>[]> {
  return asList(await getJson(`${REST}/${path}?${new URLSearchParams({ ...parameters, apikey: key })}`));
}

export function createIndexQuotes(key: string): QuoteProviderFactory {
  /** Outlives each connection, because hiding the app ends one. */
  const askedAt = new Map<string, number>();

  return (events) => {
    let isDown = false;
    /** Refusals in a row for asking too much. The first may pass within a minute, but a day's allowance won't. */
    let limited = 0;
    async function askFor({ id, symbol }: Instrument): Promise<void> {
      if (Date.now() - (askedAt.get(id) ?? -Infinity) < FRESH_FOR) return;
      try {
        const [level] = await ask(key, 'quote', { symbol });
        askedAt.set(id, Date.now());
        isDown = false;
        limited = 0;
        const price = asPrice(level?.['price']);
        const time = asPrice(level?.['timestamp']);
        if (price === null || time === null) events.onIndicatorProblem?.(id, 'empty');
        else events.onSnapshot(id, { price, time: time * 1000, previousClose: asPrice(level?.['previousClose']) });
        events.onStatus('live');
      } catch (error) {
        if (!(error instanceof ProviderError)) throw error;
        isDown = error.reason === 'unreachable';
        limited = error.reason === 'too-many-requests' ? limited + 1 : 0;
        events.onIndicatorProblem?.(id, error.reason);
        if (error.reason === 'not-covered') {
          askedAt.set(id, Date.now());
          events.onNotCovered(id);
        } else if (error.reason === 'key-refused') provider.stop();
        else if (isDown) events.onStatus('down');
      }
    }

    const poll = pollInTurn(askFor, () => (isDown || limited === 1 ? RETRY_GAP : limited > 1 || hasAskedAll() ? CALM_GAP : FIRST_ROUND_GAP));
    let wanted: readonly Instrument[] = [];
    const hasAskedAll = () => wanted.every(({ id }) => askedAt.has(id));

    const provider = {
      id: 'modeling-prep',
      setInstruments(instruments: readonly Instrument[]) {
        wanted = instruments;
        poll.setInstruments(instruments);
      },
      stop: () => poll.stop(),
    };
    return provider;
  };
}

export function createIndexHistory(key: string): HistoryProvider {
  return {
    async daily(instrument, from) {
      if (!isIndicator(instrument)) throw new ProviderError('not-covered');
      const days = await ask(key, 'historical-price-eod/full', { symbol: instrument.symbol, ...(from ? { from } : {}) });
      const closes = days.flatMap(({ date, volume, ...day }): DailyClose[] => {
        const [close, open, high, low] = [asPrice(day['close']), asPrice(day['open']), asPrice(day['high']), asPrice(day['low'])];
        if (close === null || typeof date !== 'string') return [];
        return [{ date: date.slice(0, 10), close, volume: asPrice(volume), ...(open !== null && high !== null && low !== null && { open, high, low }) }];
      });
      return { currency: instrument.currency, closes: closes.sort((a, b) => a.date.localeCompare(b.date)) };
    },
    intraday: () => Promise.reject(new ProviderError('not-covered')),
  };
}

export function createIndexCheck(key: string): IndicatorCheck {
  return async ({ symbol }) => {
    try {
      const [level] = await ask(key, 'quote', { symbol });
      return asPrice(level?.['price']) !== null;
    } catch (error) {
      if (error instanceof ProviderError && error.reason === 'not-covered') return false;
      throw error;
    }
  };
}

/** Throws a ProviderError if the key doesn't work. */
export async function testModelingPrepKey(key: string): Promise<void> {
  const [level] = await ask(key, 'quote', { symbol: TEST_INDEX });
  if (asPrice(level?.['price']) === null) throw new ProviderError('not-covered');
}
