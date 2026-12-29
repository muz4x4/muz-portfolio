import { addDays, isWeekend, type DailySeries, type Instrument, type IsoDate } from '../domain';
import { asPrice, asRecord, getJson } from './http';
import { pollInTurn } from './pollInTurn';
import { ProviderError, type HistoryProvider, type QuoteProviderFactory } from './provider';

/** Spot prices of coins and gold, asked for every few seconds. Needs no account. Used for whatever Kraken can't help with. */
const ROUND = 10_000;

/** The price now or, with a past date, as that day began in UTC. Today's date gives the price now. */
async function spotPrice(symbol: string, currency: string, date?: IsoDate): Promise<number | null> {
  const body = await getJson(`https://api.coinbase.com/v2/prices/${encodeURIComponent(`${symbol}-${currency}`)}/spot${date ? `?date=${date}` : ''}`);
  return asPrice(asRecord(asRecord(body)['data'])['amount']);
}

const dayInUtc = (time: number): IsoDate => new Date(time).toISOString().slice(0, 10);

export const createCoinbaseQuotes: QuoteProviderFactory = (events) => {
  async function ask(item: Instrument): Promise<void> {
    try {
      const price = await spotPrice(item.symbol, item.currency);
      if (price !== null) events.onSnapshot(item.id, { price, time: Date.now(), previousClose: null });
      events.onStatus('live');
    } catch {
      events.onStatus('down');
    }
  }

  const poll = pollInTurn(ask, (count) => ROUND / Math.max(count, 1));
  return { id: 'coinbase', setInstruments: poll.setInstruments, stop: poll.stop };
};

const YEARS_OF_GOLD = 2;
/** One request a day of history, so several go at once. Two years take about 15 seconds, once. */
const AT_ONCE = 12;

/** Gold's past prices, in US$. The free Twelve Data plan has no metals, and nobody free has them minute by minute. */
export function createGoldHistory(): HistoryProvider {
  /** Shared by gold in US$ and in A$, which are asked for together. */
  const asked = new Map<string, Promise<DailySeries>>();

  async function load(symbol: string, from: IsoDate, today: IsoDate): Promise<DailySeries> {
    const dates: IsoDate[] = [];
    // A day ends where the next one begins, so yesterday's end can't be had until tomorrow.
    for (let date = from; addDays(date, 1) < today; date = addDays(date, 1)) {
      if (!isWeekend(date)) dates.push(date);
    }
    const closes: DailySeries['closes'] = [];
    for (let at = 0; at < dates.length; at += AT_ONCE) {
      const prices = await Promise.all(dates.slice(at, at + AT_ONCE).map(async (date) => {
        const close = await spotPrice(symbol, 'USD', addDays(date, 1));
        return close === null ? [] : [{ date, close, volume: null }];
      }));
      closes.push(...prices.flat());
    }
    return { currency: 'USD', closes: withoutFrozenDays(closes) };
  }

  return {
    daily({ symbol }, from) {
      const today = dayInUtc(Date.now());
      const start = from ?? addDays(today, -365 * YEARS_OF_GOLD);
      const key = `${symbol} ${start} ${today}`;
      const known = asked.get(key);
      if (known) return known;
      const result = load(symbol, start, today);
      asked.set(key, result);
      result.catch(() => asked.delete(key));
      return result;
    },
    /** Only how each past day began, which is nothing for a single day or less. The app adds what it sees while open. */
    async intraday({ symbol }, span) {
      if (span !== 5) throw new ProviderError('not-covered');
      const today = dayInUtc(Date.now());
      const dates = Array.from({ length: 7 }, (_, index) => addDays(today, index - 7));
      const points = await Promise.all(dates.map(async (date) => ({ time: Date.parse(`${date}T00:00:00Z`), price: await spotPrice(symbol, 'USD', date) })));
      const known = points.flatMap(({ time, price }) => (price === null ? [] : [{ time, price }]));
      return { currency: 'USD', points: known };
    },
  };
}

/** Longer than any holiday, when gold's price does stand still. */
const LONGEST_STILL = 3;

/** This source once repeated one price for two months. A price that never moves is a fault, so those days are left out. */
function withoutFrozenDays(closes: DailySeries['closes']): DailySeries['closes'] {
  const isSame = (index: number, by: number) => closes[index]?.close === closes[index + by]?.close;
  return closes.filter((_, index) => {
    let [first, last] = [index, index];
    while (first > 0 && isSame(first, -1)) first -= 1;
    while (last < closes.length - 1 && isSame(last, 1)) last += 1;
    return index === first || last - first < LONGEST_STILL;
  });
}
