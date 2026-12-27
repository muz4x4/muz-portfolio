import {
  CURRENCIES, checkTrades, isIsoDate, type CashEntry, type ChangeLog, type Instrument, type Portfolio, type Trade, type TypedPrice,
} from '../domain';

/**
 * The version of the saved shape, used on the device and inside backups. To change the
 * shape, raise this, add a step to UPGRADES, and test it with data from the old version.
 */
export const PORTFOLIO_FORMAT = 1;

type Upgrade = (older: unknown) => unknown;
/** UPGRADES[1] turns format 1 into format 2, and so on. */
const UPGRADES: Record<number, Upgrade> = {};

/** Saved data that cannot be trusted. The app must stop and say so, never replace it. */
export class UnreadableDataError extends Error {
  override name = 'UnreadableDataError';
}

export function readPortfolio(format: unknown, value: unknown): Portfolio {
  if (typeof format !== 'number' || !Number.isInteger(format) || format < 1) fail('the format number is missing');
  if (format > PORTFOLIO_FORMAT) {
    throw new UnreadableDataError('This data was saved by a newer version of the app. Update the app, then try again.');
  }
  let current = value;
  for (let step = format; step < PORTFOLIO_FORMAT; step += 1) {
    const upgrade = UPGRADES[step];
    if (!upgrade) fail(`there is no upgrade from format ${step}`);
    current = upgrade(current);
  }
  return checkPortfolio(current);
}

function checkPortfolio(value: unknown): Portfolio {
  const root = record(value, 'portfolio');
  const portfolio: Portfolio = {
    instruments: Object.fromEntries(
      Object.entries(record(root['instruments'], 'instruments')).map(([id, item]) => [id, readInstrument(id, item)]),
    ),
    trades: list(root['trades'], 'trades').map(readTrade),
    cashEntries: list(root['cashEntries'], 'cashEntries').map(readCashEntry),
    watchlist: list(root['watchlist'], 'watchlist').map((id) => text(id, 'watchlist')),
    typedPrices: Object.fromEntries(
      Object.entries(record(root['typedPrices'], 'typedPrices')).map(([id, item]) => [id, readTypedPrice(item)]),
    ),
    changes: readChangeLog(root['changes']),
  };

  for (const id of [...portfolio.trades.map((trade) => trade.instrumentId), ...portfolio.watchlist]) {
    if (!Object.hasOwn(portfolio.instruments, id)) fail('an item is missing its details');
  }
  for (const id of Object.keys(portfolio.instruments)) {
    if (checkTrades(portfolio.trades.filter((trade) => trade.instrumentId === id))) fail('a sale is larger than the holding');
  }
  return portfolio;
}

function readInstrument(id: string, value: unknown): Instrument {
  const item = record(value, 'instrument');
  if (item['id'] !== id) fail('an item has the wrong id');
  return {
    id,
    kind: oneOf(item['kind'], ['stock', 'crypto', 'currency'], 'kind'),
    symbol: text(item['symbol'], 'symbol'),
    name: text(item['name'], 'name'),
    currency: oneOf(item['currency'], CURRENCIES, 'currency'),
    priceSource: oneOf(item['priceSource'], ['feed', 'typed'], 'priceSource'),
  };
}

function readTrade(value: unknown): Trade {
  const trade = record(value, 'trade');
  const units = amount(trade['units'], 'units');
  if (units === 0) fail('a trade has no units');
  const date = text(trade['date'], 'date');
  if (!isIsoDate(date)) fail('a trade has a wrong date');
  return {
    id: text(trade['id'], 'id'),
    instrumentId: text(trade['instrumentId'], 'instrumentId'),
    side: oneOf(trade['side'], ['opening', 'buy', 'sell'], 'side'),
    units,
    priceEach: trade['priceEach'] === null ? null : amount(trade['priceEach'], 'priceEach'),
    totalHome: amount(trade['totalHome'], 'totalHome'),
    date,
    reference: trade['reference'] === null ? null : text(trade['reference'], 'reference'),
    enteredAt: amount(trade['enteredAt'], 'enteredAt'),
  };
}

function readCashEntry(value: unknown): CashEntry {
  const entry = record(value, 'cash entry');
  return {
    id: text(entry['id'], 'id'),
    balance: amount(entry['balance'], 'balance'),
    enteredAt: amount(entry['enteredAt'], 'enteredAt'),
    note: entry['note'] === null ? null : text(entry['note'], 'note'),
  };
}

function readTypedPrice(value: unknown): TypedPrice {
  const typed = record(value, 'typed price');
  return { price: amount(typed['price'], 'price'), enteredAt: amount(typed['enteredAt'], 'enteredAt') };
}

function readChangeLog(value: unknown): ChangeLog {
  const log = record(value, 'change log');
  const times = (name: string) =>
    Object.fromEntries(Object.entries(record(log[name], name)).map(([id, time]) => [id, amount(time, name)]));
  return {
    trades: times('trades'),
    deletedTrades: times('deletedTrades'),
    watchlist: log['watchlist'] === null ? null : amount(log['watchlist'], 'watchlist time'),
  };
}

function fail(reason: string): never {
  throw new UnreadableDataError(`The saved data can’t be read: ${reason}.`);
}

function record(value: unknown, name: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) fail(`${name} is missing`);
  return value as Record<string, unknown>;
}

function list(value: unknown, name: string): unknown[] {
  if (!Array.isArray(value)) fail(`${name} is missing`);
  return value;
}

function text(value: unknown, name: string): string {
  if (typeof value !== 'string') fail(`${name} is not text`);
  return value;
}

function amount(value: unknown, name: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) fail(`${name} is not an amount`);
  return value;
}

function oneOf<T extends string>(value: unknown, options: readonly T[], name: string): T {
  const match = options.find((option) => option === value);
  if (match === undefined) fail(`${name} is not known`);
  return match;
}
