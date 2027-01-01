import {
  addDays, createInstrument, exchangeDate, extendedDay, instrumentId, isIndicator, isWeekend, localDate, type CurrencyCode, type DailyClose, type DailySeries, type Instrument,
  type IsoDate, type PricePoint, type Timestamp,
} from '../domain';
import type { HistoryProvider, QuoteProviderFactory, RateHistoryProvider, RateProvider, SymbolSearch } from './provider';

/**
 * An invented market for the demo. It follows the same interfaces as the real providers,
 * so the demo exercises the same code as real use, and it never touches the network.
 * Unlike a real market it always moves, so there is something to see at any hour.
 */
const DEMO_PRICES = [246, 402, 44, 171, 25, 218, 37, 58, 331, 8, 29, 84, 122, 66, 159, 73, 510, 95];
export const DEMO_COMPANIES = DEMO_PRICES.map((price, index) => ({
  symbol: `DEMO${index + 1}`,
  name: `Demo Company ${index + 1}`,
  price,
}));

/** In A$. */
const COIN_PRICES: Record<string, number> = { BTC: 100_000, SOL: 200, XAU: 5_000 };
const INDICATOR_LEVELS: Record<string, number> = { '^DEMO500': 6_500, '^DEMOVIX': 17 };
const USD_PER_AUD = 0.7;
const HISTORY_DAYS = 365 * 5 + 30;
const TICK = 1_500;

export function demoInstrument(index: number): Instrument {
  const company = DEMO_COMPANIES[index];
  if (!company) throw new Error(`There is no demo company ${index}`);
  return createInstrument('stock', company.symbol, company.name, 'USD');
}

/** A repeatable "random" number from 0 to 1. */
function noise(seed: number): number {
  const x = Math.sin(seed * 127.1) * 43_758.5453;
  return x - Math.floor(x);
}

/** Kept small at every letter. A number too large to hold exactly would give every company the same seed. */
function seedOf(instrument: Instrument): number {
  // A coin moves alike in every currency.
  const name = instrument.kind === 'crypto' ? instrumentId('crypto', instrument.symbol) : instrument.id;
  return [...name].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 9973, 7);
}

function basePrice(instrument: Instrument): number {
  if (instrument.kind === 'crypto') return (COIN_PRICES[instrument.symbol] ?? 10) * demoRate('AUD', instrument.currency);
  if (instrument.kind === 'currency') return USD_PER_AUD;
  return INDICATOR_LEVELS[instrument.symbol] ?? DEMO_COMPANIES.find((company) => company.symbol === instrument.symbol)?.price ?? 50;
}

/** The invented price some days ago: a slow climb with waves of different lengths on top. */
function priceDaysAgo(instrument: Instrument, days: number): number {
  const seed = seedOf(instrument);
  const growth = Math.exp(-days * (0.0002 + noise(seed) * 0.0007));
  const waves =
    0.09 * Math.sin(days / 61 + seed) + 0.05 * Math.sin(days / 17 + seed * 2) + 0.022 * (noise(seed + Math.floor(days)) - 0.5);
  const atStart = 0.09 * Math.sin(seed) + 0.05 * Math.sin(seed * 2) + 0.022 * (noise(seed) - 0.5);
  return basePrice(instrument) * growth * (1 + waves - atStart);
}

/** Busier on some days than others, with a big day now and then. `share` is how much of a day it covers. */
function volumeAt(instrument: Instrument, position: number, share: number): number {
  const lift = noise(seedOf(instrument) + Math.round(position * 1000) * 0.7);
  return Math.round(4_000_000 * share * (0.4 + lift + (lift > 0.93 ? 2 : 0)));
}

function demoDay(instrument: Instrument, date: IsoDate, days: number): DailyClose {
  const close = priceDaysAgo(instrument, days);
  const open = priceDaysAgo(instrument, days + 1);
  const reach = 0.012 * noise(seedOf(instrument) + days * 3);
  return { date, open, high: Math.max(open, close) * (1 + reach), low: Math.min(open, close) * (1 - reach), close, volume: volumeAt(instrument, days, 1) };
}

/** The latest weekday whose session has finished in New York. */
function lastSession(now: Timestamp): IsoDate {
  let date = exchangeDate(now);
  if (extendedDay(date).regularCloses > now) date = addDays(date, -1);
  while (isWeekend(date)) date = addDays(date, -1);
  return date;
}

export function createDemoMarket() {
  // Settled once. If the market closes while the demo is open, a later day's price would sit beside graphs that end the day before.
  const latest = lastSession(Date.now());

  const quotes: QuoteProviderFactory = (events) => {
    let wanted: readonly Instrument[] = [];
    let tick = 0;

    function send(instrument: Instrument): void {
      const drift = 1 + 0.0015 * Math.sin(tick * 0.7 + seedOf(instrument)) + 0.0008 * (noise(tick + seedOf(instrument)) - 0.5);
      const isStock = instrument.kind === 'stock';
      const now = Date.now();
      const time = isStock ? extendedDay(latest).regularCloses : now;
      const price = priceDaysAgo(instrument, 0) * drift;
      events.onSnapshot(instrument.id, { price, time, previousClose: priceDaysAgo(instrument, 1) });
      if (isStock && !isIndicator(instrument)) events.onTrade(instrument.id, { price: price * (1 + 0.012 * (noise(seedOf(instrument)) - 0.4)), time: time + 90 * 60_000 + tick });
    }

    const timer = setInterval(() => {
      tick += 1;
      wanted.filter((_, index) => (index + tick) % 3 === 0).forEach(send);
    }, TICK);
    events.onStatus('live');

    return {
      id: 'demo',
      setInstruments(instruments) {
        wanted = instruments;
        instruments.forEach(send);
      },
      stop: () => clearInterval(timer),
    };
  };

  const history: HistoryProvider = {
    async daily(instrument, from) {
      const closes: DailySeries['closes'] = [];
      for (let days = HISTORY_DAYS; days >= 0; days -= 1) {
        const date = addDays(latest, -days);
        if ((from && date < from) || (instrument.kind === 'stock' && isWeekend(date))) continue;
        closes.push(demoDay(instrument, date, days));
      }
      return { currency: instrument.currency, closes };
    },
    async intraday(instrument, span) {
      const days = span === 'hours' ? 1 : 7;
      const now = Date.now();
      const points: PricePoint[] = [];
      const step = span === 'hours' ? 60_000 : 5 * 60_000;
      if (instrument.kind !== 'stock') {
        for (let time = now - days * 86_400_000; time < now; time += step) {
          points.push({ time, price: priceDaysAgo(instrument, 0) * wobble(instrument, (now - time) / 86_400_000), volume: volumeAt(instrument, (now - time) / 86_400_000, 0.004) });
        }
        return { currency: instrument.currency, points };
      }
      let date = latest;
      for (let session = 0; session < days; session += 1) {
        const { regularOpens, regularCloses } = extendedDay(date);
        const opened = priceDaysAgo(instrument, session + 1);
        const closed = priceDaysAgo(instrument, session);
        for (let time = regularOpens; time < regularCloses; time += step) {
          const share = (time - regularOpens) / (regularCloses - regularOpens);
          points.push({ time, price: (opened + (closed - opened) * share) * wobble(instrument, share + session), volume: volumeAt(instrument, share + session, 0.013) });
        }
        do date = addDays(date, -1);
        while (isWeekend(date));
      }
      points.sort((a, b) => a.time - b.time);
      return { currency: instrument.currency, points };
    },
  };

  const rates: RateProvider & RateHistoryProvider = {
    latest: async (from, to) => ({ rate: demoRate(from, to), time: Date.now() }),
    async daily(from, to, start) {
      const today = localDate(Date.now());
      const closes: DailySeries['closes'] = [];
      for (let date = start; date <= today; date = addDays(date, 1)) closes.push({ date, close: demoRate(from, to) });
      return { currency: to, closes };
    },
  };

  const search: SymbolSearch = {
    async search(text) {
      const wanted = text.trim().toLowerCase();
      return DEMO_COMPANIES.filter(({ symbol, name }) => `${symbol} ${name}`.toLowerCase().includes(wanted)).slice(0, 6);
    },
  };

  return { quotes, history, rates, search };
}

function wobble(instrument: Instrument, position: number): number {
  const seed = seedOf(instrument);
  return 1 + 0.008 * Math.sin(position * 9 + seed) * Math.sin(position * Math.PI) + 0.003 * (noise(seed + Math.round(position * 300)) - 0.5);
}

function demoRate(from: CurrencyCode, to: CurrencyCode): number {
  const perAud: Record<CurrencyCode, number> = { AUD: 1, USD: USD_PER_AUD, CAD: 0.95 };
  return perAud[to] / perAud[from];
}
