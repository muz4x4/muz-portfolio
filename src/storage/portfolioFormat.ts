import {
  CURRENCIES, checkTrades, type Asset, type BrokerValues, type CashEntry, type ChangeLog, type Instrument, type Movement, type Portfolio, type StockSplit, type Trade, type TradeVersion, type TypedPrice, type Valuation,
} from '../domain';
import { amount, fail, isoDate, list, NewerVersionError, number, oneOf, record, text } from './savedFields';

/**
 * The version of the saved shape, used on the device and inside backups. To change the
 * shape, raise this, add a step to UPGRADES, and test it with data from the old version.
 * The trades and movements in a sync record (syncFormat.ts) have the same shape, so upgrade those too.
 */
export const PORTFOLIO_FORMAT = 6;

type Upgrade = (older: unknown) => unknown;
/** UPGRADES[1] turns format 1 into format 2, and so on. */
const UPGRADES: Record<number, Upgrade> = {
  // Version 0.3.0 added movements, broker names, and where each trade came from.
  1: (older) => {
    const root = record(older, 'portfolio');
    return {
      ...root,
      trades: list(root['trades'], 'trades').map((trade) => ({ ...record(trade, 'trade'), source: 'typed' })),
      movements: [],
      brokerNames: {},
      changes: { ...record(root['changes'], 'change log'), movements: {}, deletedMovements: {} },
    };
  },
  // Version 0.4.0 added how recent the broker's cash file is. Before that, only its newest line can say.
  2: (older) => {
    const root = record(older, 'portfolio');
    const fileDates = list(root['movements'], 'movements').map(readMovement)
      .filter(({ source, reference }) => source === 'file' && reference !== null).map(({ date }) => date);
    return { ...root, cashFileOn: fileDates.sort().at(-1) ?? null };
  },
  // Version 0.10.0 keeps what a broker's file gave when the user corrects or deletes a trade. What was changed before that isn't known.
  3: (older) => ({ ...record(older, 'portfolio'), removedTrades: {} }),
  // Version 0.17.0 added share splits.
  4: (older) => {
    const root = record(older, 'portfolio');
    return { ...root, splits: [], changes: { ...record(root['changes'], 'change log'), splits: {}, deletedSplits: {} } };
  },
  // Version 0.18.0 added assets that the user values by hand.
  5: (older) => {
    const root = record(older, 'portfolio');
    const changes = { ...record(root['changes'], 'change log'), assets: {}, deletedAssets: {}, valuations: {}, deletedValuations: {}, assetOrder: null };
    return { ...root, assets: [], valuations: [], assetOrder: [], changes };
  },
};

export function readPortfolio(format: unknown, value: unknown): Portfolio {
  if (typeof format !== 'number' || !Number.isInteger(format) || format < 1) fail('the format number is missing');
  if (format > PORTFOLIO_FORMAT) {
    throw new NewerVersionError('This data was saved by a newer version of the app. Update the app, then try again.');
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
    movements: list(root['movements'], 'movements').map(readMovement),
    splits: list(root['splits'], 'splits').map(readSplit),
    assets: list(root['assets'], 'assets').map(readAsset),
    valuations: list(root['valuations'], 'valuations').map(readValuation),
    assetOrder: list(root['assetOrder'], 'assetOrder').map((id) => text(id, 'assetOrder')),
    watchlist: list(root['watchlist'], 'watchlist').map((id) => text(id, 'watchlist')),
    typedPrices: Object.fromEntries(
      Object.entries(record(root['typedPrices'], 'typedPrices')).map(([id, item]) => [id, readTypedPrice(item)]),
    ),
    brokerNames: Object.fromEntries(
      Object.entries(record(root['brokerNames'], 'brokerNames')).map(([name, id]) => [name, text(id, 'brokerNames')]),
    ),
    cashFileOn: root['cashFileOn'] === null ? null : isoDate(root['cashFileOn']),
    removedTrades: Object.fromEntries(
      Object.entries(record(root['removedTrades'], 'removedTrades')).map(([id, item]) => [id, readVersion(item)]),
    ),
    changes: readChangeLog(root['changes']),
  };

  for (const id of [...portfolio.trades.map((trade) => trade.instrumentId), ...portfolio.watchlist, ...Object.values(portfolio.brokerNames)]) {
    if (!Object.hasOwn(portfolio.instruments, id)) fail('an item is missing its details');
  }
  for (const id of Object.keys(portfolio.instruments)) {
    if (checkTrades(portfolio.trades.filter((trade) => trade.instrumentId === id), portfolio.splits)) fail('a sale is larger than the holding');
  }
  return portfolio;
}

export function readInstrument(id: string, value: unknown): Instrument {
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

export function readVersion(value: unknown): TradeVersion {
  const version = record(value, 'trade version');
  const trade = readTrade(version['trade']);
  return { trade, instrument: readInstrument(trade.instrumentId, version['instrument']) };
}

export function readTrade(value: unknown): Trade {
  const trade = record(value, 'trade');
  return {
    id: text(trade['id'], 'id'),
    instrumentId: text(trade['instrumentId'], 'instrumentId'),
    ...readBrokerValues(trade),
    source: oneOf(trade['source'], ['typed', 'file'], 'source'),
    enteredAt: amount(trade['enteredAt'], 'enteredAt'),
    ...(trade['original'] === undefined ? {} : { original: readBrokerValues(record(trade['original'], 'original')) }),
  };
}

function readBrokerValues(trade: Record<string, unknown>): BrokerValues {
  const units = amount(trade['units'], 'units');
  if (units === 0) fail('a trade has no units');
  return {
    side: oneOf(trade['side'], ['opening', 'buy', 'sell'], 'side'),
    units,
    priceEach: trade['priceEach'] === null ? null : amount(trade['priceEach'], 'priceEach'),
    totalHome: amount(trade['totalHome'], 'totalHome'),
    date: isoDate(trade['date']),
    reference: trade['reference'] === null ? null : text(trade['reference'], 'reference'),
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

export function readMovement(value: unknown): Movement {
  const movement = record(value, 'movement');
  return {
    id: text(movement['id'], 'id'),
    kind: oneOf(movement['kind'], ['money-in', 'money-out', 'dividend', 'other'], 'kind'),
    amount: number(movement['amount'], 'amount'),
    date: isoDate(movement['date']),
    note: movement['note'] === null ? null : text(movement['note'], 'note'),
    reference: movement['reference'] === null ? null : text(movement['reference'], 'reference'),
    source: oneOf(movement['source'], ['typed', 'file'], 'source'),
    enteredAt: amount(movement['enteredAt'], 'enteredAt'),
  };
}

export function readSplit(value: unknown): StockSplit {
  const split = record(value, 'split');
  const [newUnits, oldUnits] = [amount(split['newUnits'], 'newUnits'), amount(split['oldUnits'], 'oldUnits')];
  if (newUnits === 0 || oldUnits === 0) fail('a split has no units');
  return {
    id: text(split['id'], 'id'), instrumentId: text(split['instrumentId'], 'instrumentId'), date: isoDate(split['date']), newUnits, oldUnits,
    enteredAt: amount(split['enteredAt'], 'enteredAt'),
  };
}

export function readAsset(value: unknown): Asset {
  const asset = record(value, 'asset');
  return { id: text(asset['id'], 'id'), name: text(asset['name'], 'name'), enteredAt: amount(asset['enteredAt'], 'enteredAt') };
}

export function readValuation(value: unknown): Valuation {
  const valuation = record(value, 'valuation');
  return {
    id: text(valuation['id'], 'id'),
    assetId: text(valuation['assetId'], 'assetId'),
    date: isoDate(valuation['date']),
    value: amount(valuation['value'], 'value'),
    comment: valuation['comment'] === null ? null : text(valuation['comment'], 'comment'),
    enteredAt: amount(valuation['enteredAt'], 'enteredAt'),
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
    movements: times('movements'),
    deletedMovements: times('deletedMovements'),
    splits: times('splits'),
    deletedSplits: times('deletedSplits'),
    assets: times('assets'),
    deletedAssets: times('deletedAssets'),
    valuations: times('valuations'),
    deletedValuations: times('deletedValuations'),
    assetOrder: log['assetOrder'] === null ? null : amount(log['assetOrder'], 'asset order time'),
    watchlist: log['watchlist'] === null ? null : amount(log['watchlist'], 'watchlist time'),
  };
}
