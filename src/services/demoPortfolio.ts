import {
  addDays, addToWatchlist, cashRecord, closeOn, createCoin, createIndicator, createInstrument, EMPTY_PORTFOLIO, HOME_CURRENCY, localDate,
  type Asset, type CashGoals, type IsoDate, type Movement, type MovementKind, type Portfolio, type Timestamp, type Trade, type Valuation,
} from '../domain';
import { DEMO_COMPANIES, demoInstrument, type ProviderSet } from '../providers';

const HELD = 15;
/** Two buys each, this many days ago. */
const BUYS = [300, 165];
const SALE = { company: 3, daysAgo: 15, units: 5 };
/** Bought once and sold completely, so the demo has a stock that is no longer held. */
const SOLD = { company: 17, boughtDaysAgo: 240, soldDaysAgo: 60, units: 8 };
/** The last payment comes out of the sale. */
const PAYMENTS = { daysAgo: [132, 102, 72, 42, 12], amount: 600 };
export const DEMO_CASH_GOALS: CashGoals = { percent: 8, monthlyOut: PAYMENTS.amount, months: 3 };
/** From the stock that was partly sold and the one sold completely, so that one list has everything. */
const DIVIDENDS = [{ company: SALE.company, daysAgo: 200, amount: 24 }, { company: SALE.company, daysAgo: 110, amount: 26.5 }, { company: SALE.company, daysAgo: 20, amount: 28 }, { company: SOLD.company, daysAgo: 75, amount: 14 }];
const FINAL_CASH = 2_500;
const FILE_DAYS_AGO = 3;
/** Small enough that everything together is still under $50,000. */
const ASSETS = [
  { name: 'Car', valued: [[170, 5_200, 'Online estimate'], [80, 4_900, 'Online estimate'], [20, 5_000, 'Dealer’s offer']] },
  { name: 'Bike', valued: [[110, 900, 'What I paid'], [25, 800, null]] },
] as const;

/** Small holdings in invented companies, under $50,000 in all so nobody is put off, at prices the demo market really had on those days. */
export async function createDemoPortfolio(market: ProviderSet, now: Timestamp): Promise<Portfolio> {
  const today = localDate(now);
  let portfolio: Portfolio = EMPTY_PORTFOLIO;
  const rate = (await market.rates[0]?.latest('USD', HOME_CURRENCY))?.rate ?? 1;
  const trades: Trade[] = [];

  for (const index of [...Array(HELD).keys(), SOLD.company]) {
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
    if (index === SOLD.company) {
      add('buy', SOLD.boughtDaysAgo, SOLD.units);
      add('sell', SOLD.soldDaysAgo, SOLD.units);
      continue;
    }
    // Cheaper companies get more units, so the list has a spread of sizes.
    const price = DEMO_COMPANIES[index]?.price ?? 100;
    const units = price > 200 ? 3 : price > 50 ? 10 : 30;
    BUYS.forEach((daysAgo) => add('buy', daysAgo, units));
    if (index === SALE.company) add('sell', SALE.daysAgo, SALE.units);
  }

  // As if a broker's files had been loaded, so the demo's cash works itself out.
  portfolio = { ...portfolio, trades, movements: demoMovements(trades, today), brokerNames: demoBrokerNames(), cashFileOn: addDays(today, -FILE_DAYS_AGO) };
  portfolio = { ...portfolio, ...demoAssets(today) };
  const watched = [
    createCoin('BTC', 'Bitcoin', 'USD'),
    createCoin('BTC', 'Bitcoin', HOME_CURRENCY),
    createCoin('SOL', 'Solana', 'USD'),
    demoInstrument(HELD),
    demoInstrument(HELD + 1),
    createInstrument('currency', 'AUD/USD', 'AUD/USD', 'USD'),
    createIndicator('DEMO500', 'Demo 500 index'),
    createIndicator('DEMOVIX', 'Demo volatility index'),
  ];
  return watched.reduce(addToWatchlist, portfolio);
}

/** As in a broker's file, where a dividend names its stock in words. */
function demoBrokerNames(): Portfolio['brokerNames'] {
  return Object.fromEntries(DIVIDENDS.map(({ company }) => demoInstrument(company)).map(({ id, name }) => [name, id]));
}

function demoAssets(today: IsoDate): Pick<Portfolio, 'assets' | 'valuations'> {
  const assets: Asset[] = [];
  const valuations: Valuation[] = [];
  ASSETS.forEach(({ name, valued }, index) => {
    const assetId = `demo-asset-${index + 1}`;
    assets.push({ id: assetId, name, enteredAt: index + 1 });
    for (const [daysAgo, value, comment] of valued) {
      valuations.push({ id: `demo-valuation-${valuations.length + 1}`, assetId, date: addDays(today, -daysAgo), value, comment, enteredAt: valuations.length + 1 });
    }
  });
  return { assets, valuations };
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
  DIVIDENDS.forEach(({ company, daysAgo, amount }) => add('dividend', daysAgo, amount, `${demoInstrument(company).name} DIVIDEND`));
  // The first payment in is whatever makes the rest add up.
  add('money-in', Math.max(...BUYS) + 5, FINAL_CASH - cashRecord({ movements, trades }).balance, 'Moved from another fund');
  return movements;
}
