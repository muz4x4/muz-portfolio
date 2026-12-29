import {
  addDays, addToWatchlist, cashRecord, closeOn, createCoin, createInstrument, EMPTY_PORTFOLIO, HOME_CURRENCY, localDate, setCash,
  type IsoDate, type Movement, type MovementKind, type Portfolio, type Timestamp, type Trade,
} from '../domain';
import { DEMO_COMPANIES, demoInstrument, type ProviderSet } from '../providers';

const HELD = 15;
/** Two buys each, this many days ago. */
const BUYS = [300, 165];
const SALE = { company: 3, daysAgo: 15, units: 25 };
/** The last payment comes out of the sale. */
const PAYMENTS = { daysAgo: [132, 102, 72, 42, 12], amount: 4_000 };
const DIVIDENDS = [{ daysAgo: 200, amount: 120 }, { daysAgo: 75, amount: 130 }];
const CASH = { daysAgo: 10, balance: 5_000 };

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
        source: 'typed',
        enteredAt: trades.length + 1,
      });
    };
    // Cheaper companies get more units, so the list has a spread of sizes.
    const price = DEMO_COMPANIES[index]?.price ?? 100;
    const units = price > 200 ? 20 : price > 50 ? 50 : 200;
    BUYS.forEach((daysAgo) => add('buy', daysAgo, units));
    if (index === SALE.company) add('sell', SALE.daysAgo, SALE.units);
  }

  portfolio = { ...portfolio, trades, movements: demoMovements(trades, today) };
  portfolio = setCash(portfolio, { id: 'demo-cash', balance: CASH.balance, enteredAt: now - CASH.daysAgo * 86_400_000, note: null });
  const watched = [
    createCoin('BTC', 'Bitcoin', 'USD'),
    createCoin('BTC', 'Bitcoin', HOME_CURRENCY),
    createCoin('SOL', 'Solana', 'USD'),
    demoInstrument(HELD),
    demoInstrument(HELD + 1),
    createInstrument('currency', 'AUD/USD', 'AUD/USD', 'USD'),
  ];
  return watched.reduce(addToWatchlist, portfolio);
}

/** Payments in, before the buys they paid for, and out. They leave exactly the demo's cash. */
function demoMovements(trades: Trade[], today: IsoDate): Movement[] {
  const movements: Movement[] = [];
  const add = (kind: MovementKind, daysAgo: number, amount: number, note: string) =>
    movements.push({
      id: `demo-movement-${movements.length + 1}`,
      kind,
      amount,
      date: addDays(today, -daysAgo),
      note,
      reference: null,
      source: 'typed',
      enteredAt: movements.length + 1,
    });

  const [, latestBuys = 0] = BUYS;
  const latestCost = trades
    .filter(({ side, date }) => side === 'buy' && date === addDays(today, -latestBuys))
    .reduce((total, trade) => total + trade.totalHome, 0);
  add('money-in', latestBuys + 5, Math.ceil(latestCost / 1_000) * 1_000, 'Added to invest');
  PAYMENTS.daysAgo.forEach((daysAgo) => add('money-out', daysAgo, -PAYMENTS.amount, 'Pension payment'));
  DIVIDENDS.forEach(({ daysAgo, amount }) => add('dividend', daysAgo, amount, 'Demo dividend'));
  // The first payment in is whatever makes the rest add up.
  add('money-in', Math.max(...BUYS) + 5, CASH.balance - cashRecord({ movements, trades }).balance, 'Moved from another fund');
  return movements;
}
