import {
  addDays, addToWatchlist, closeOn, createInstrument, EMPTY_PORTFOLIO, HOME_CURRENCY, localDate, setCash,
  type Portfolio, type Timestamp, type Trade,
} from '../domain';
import { DEMO_COMPANIES, demoInstrument, type ProviderSet } from '../providers';

const HELD = 15;
/** Two buys each, this many days ago. */
const BUYS = [300, 165];
const SALE = { company: 3, daysAgo: 15, units: 25 };

/** Round-number holdings in invented companies, at prices the demo market really had on those days. */
export async function createDemoPortfolio(market: ProviderSet, now: Timestamp): Promise<Portfolio> {
  const today = localDate(now);
  let portfolio: Portfolio = EMPTY_PORTFOLIO;
  const rate = (await market.rates[0]?.latest('USD', HOME_CURRENCY))?.rate ?? 1;
  const trades: Trade[] = [];

  for (let index = 0; index < HELD; index += 1) {
    const instrument = demoInstrument(index);
    portfolio = { ...portfolio, instruments: { ...portfolio.instruments, [instrument.id]: instrument } };
    const history = await market.history?.daily(instrument, null);
    const add = (side: Trade['side'], daysAgo: number, units: number) => {
      const date = addDays(today, -daysAgo);
      const price = Math.round((history && closeOn(history, date)) || (DEMO_COMPANIES[index]?.price ?? 1));
      trades.push({
        id: `demo-${trades.length + 1}`,
        instrumentId: instrument.id,
        side,
        units,
        priceEach: price,
        totalHome: Math.round(units * price * rate),
        date,
        reference: null,
        enteredAt: trades.length + 1,
      });
    };
    // Cheaper companies get more units, so the list has a spread of sizes.
    const price = DEMO_COMPANIES[index]?.price ?? 100;
    const units = price > 200 ? 20 : price > 50 ? 50 : 200;
    BUYS.forEach((daysAgo) => add('buy', daysAgo, units));
    if (index === SALE.company) add('sell', SALE.daysAgo, SALE.units);
  }

  portfolio = { ...portfolio, trades };
  portfolio = setCash(portfolio, { id: 'demo-cash', balance: 5_000, enteredAt: now - 19 * 86_400_000, note: null });
  const watched = [
    createInstrument('crypto', 'BTC', 'Bitcoin', HOME_CURRENCY),
    createInstrument('crypto', 'SOL', 'Solana', HOME_CURRENCY),
    demoInstrument(HELD),
    demoInstrument(HELD + 1),
    createInstrument('currency', 'AUD/USD', 'AUD/USD', 'USD'),
  ];
  return watched.reduce(addToWatchlist, portfolio);
}
