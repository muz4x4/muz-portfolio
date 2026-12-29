import type { CurrencyCode, DailyClose, DailySeries, Instrument, PricePoint } from '../domain';
import { asList, asPrice, asRecord, getJson } from './http';
import { ProviderError, type HistoryProvider, type RateProvider } from './provider';
import { createRateLimiter } from './rateLimiter';

/** Price history and the live exchange rate. The free plan allows 8 requests a minute. */
const REST = 'https://api.twelvedata.com';
const REQUESTS_PER_MINUTE = 8;
/** Kept free for the graph on the screen, whatever is being downloaded behind it. */
const KEPT_FOR_SCREEN = 2;
const LONGEST_HISTORY = 5000;

const INTRADAY = {
  hours: { interval: '1min', outputsize: 300 },
  5: { interval: '5min', outputsize: 500 },
} as const;
/** A coin trades all week, so a week of it holds more. */
const COIN_WEEK = 2_100;

export function createTwelveData(key: string): HistoryProvider & RateProvider {
  const limited = createRateLimiter(REQUESTS_PER_MINUTE, 61_000, KEPT_FOR_SCREEN);

  /** Errors arrive as a successful reply with an error inside, so the body must be checked. */
  async function ask(path: string, parameters: Record<string, string>): Promise<Record<string, unknown>> {
    const query = new URLSearchParams({ ...parameters, apikey: key });
    const body = asRecord(await getJson(`${REST}/${path}?${query}`));
    if (body['status'] !== 'error') return body;
    switch (body['code']) {
      case 401:
        throw new ProviderError('key-refused');
      case 429:
        throw new ProviderError('too-many-requests');
      case 400:
      case 403:
      case 404:
        throw new ProviderError('not-covered');
      default:
        throw new ProviderError('unreachable');
    }
  }

  return {
    daily: (instrument, from) =>
      limited(async (): Promise<DailySeries> => {
        const body = await ask('time_series', {
          ...symbolFor(instrument),
          interval: '1day',
          outputsize: String(LONGEST_HISTORY),
          ...(from ? { start_date: from } : {}),
        });
        const closes = asList(body['values']).flatMap(({ datetime, close, volume, ...others }): DailyClose[] => {
          const price = asPrice(close);
          if (price === null || typeof datetime !== 'string') return [];
          const [open, high, low] = [asPrice(others['open']), asPrice(others['high']), asPrice(others['low'])];
          const candle = open !== null && high !== null && low !== null ? { open, high, low } : {};
          return [{ date: datetime.slice(0, 10), close: price, volume: asPrice(volume), ...candle }];
        });
        closes.sort((a, b) => a.date.localeCompare(b.date));
        return { currency: historyCurrency(instrument), closes };
      }),

    intraday: (instrument, span, turn = { urgency: 'now' }) =>
      limited(async () => {
        const { interval, outputsize } = INTRADAY[span];
        const body = await ask('time_series', {
          ...symbolFor(instrument),
          interval,
          outputsize: String(span === 5 && instrument.kind === 'crypto' ? COIN_WEEK : outputsize),
          timezone: 'UTC',
        });
        const points = asList(body['values']).flatMap(({ datetime, close, volume }): PricePoint[] => {
          const price = asPrice(close);
          const time = Date.parse(`${String(datetime).replace(' ', 'T')}Z`);
          return price === null || Number.isNaN(time) ? [] : [{ time, price, ...(asPrice(volume) !== null && { volume: Number(volume) }) }];
        });
        points.sort((a, b) => a.time - b.time);
        return { currency: historyCurrency(instrument), points };
      }, turn),

    latest: (from, to) =>
      limited(async () => {
        // Pairs are quoted the usual way round, so A$ comes first.
        const isInverted = to === 'AUD';
        const body = await ask('price', { symbol: isInverted ? `${to}/${from}` : `${from}/${to}` });
        const price = asPrice(body['price']);
        if (price === null) throw new ProviderError('not-covered');
        return { rate: isInverted ? 1 / price : price, time: Date.now() };
      }, { urgency: 'now' }),
  };
}

function symbolFor(instrument: Instrument): Record<string, string> {
  return { symbol: instrument.kind === 'crypto' ? `${instrument.symbol}/USD` : instrument.symbol };
}

function historyCurrency(instrument: Instrument): CurrencyCode {
  return instrument.kind === 'crypto' ? 'USD' : instrument.currency;
}

/** Throws a ProviderError if the key doesn't work. */
export async function testTwelveDataKey(key: string): Promise<{ rate: number }> {
  const { rate } = await createTwelveData(key).latest('AUD', 'USD');
  return { rate };
}
