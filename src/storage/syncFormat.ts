import type { Clash, SyncRecord, Timestamp, TradeVersion } from '../domain';
import { amount, list, oneOf, readInstrument, readMovement, readTrade, record, text } from './portfolioFormat';

/** Reads the part of the saved data that only merging uses. Fails like `readPortfolio`, because it can hold trades. */
export function readSyncRecord(value: unknown): SyncRecord {
  const root = record(value, 'sync record');
  const earlier = record(root['earlier'], 'earlier versions');
  const noted = record(root['noted'], 'noted changes');
  return {
    earlier: {
      trades: readEach(earlier['trades'], readTimes),
      movements: readEach(earlier['movements'], readTimes),
      watchlist: readTimes(earlier['watchlist']),
      cashFile: readTimes(earlier['cashFile']),
    },
    noted: {
      cash: readEach(noted['cash'], readTime),
      prices: readEach(noted['prices'], readTime),
      names: readEach(noted['names'], readTime),
      cashFile: noted['cashFile'] === null ? null : readTime(noted['cashFile']),
    },
    clashes: list(root['clashes'], 'clashes').map(readClash),
    setAside: list(root['setAside'], 'set-aside trades').map((item) => (
      { ...readVersion(item), changedAt: readTime(record(item, 'set-aside trade')['changedAt']) }
    )),
  };
}

function readClash(value: unknown): Clash {
  const clash = record(value, 'clash');
  const kind = oneOf(clash['kind'], ['trade', 'movement', 'cash'], 'clash kind');
  if (kind === 'cash') return { kind, keptId: text(clash['keptId'], 'keptId'), otherId: text(clash['otherId'], 'otherId') };
  const shared = { recordId: text(clash['recordId'], 'recordId'), keptAt: readTime(clash['keptAt']), otherAt: readTime(clash['otherAt']) };
  const other = clash['other'];
  if (kind === 'trade') return { kind, ...shared, other: other === null ? null : readVersion(other) };
  return { kind, ...shared, other: other === null ? null : readMovement(other) };
}

function readVersion(value: unknown): TradeVersion {
  const version = record(value, 'trade version');
  const trade = readTrade(version['trade']);
  return { trade, instrument: readInstrument(trade.instrumentId, version['instrument']) };
}

function readEach<T>(value: unknown, read: (item: unknown) => T): Record<string, T> {
  return Object.fromEntries(Object.entries(record(value, 'times')).map(([id, item]) => [id, read(item)]));
}

function readTimes(value: unknown): Timestamp[] {
  return list(value, 'times').map(readTime);
}

function readTime(value: unknown): Timestamp {
  return amount(value, 'time');
}
