import type { Clash, SyncRecord, Timestamp } from '../domain';
import { readAsset, readMovement, readSplit, readValuation, readVersion } from './portfolioFormat';
import { amount, list, oneOf, record, text } from './savedFields';

/** Reads the part of the saved data that only merging uses. Fails like `readPortfolio`, because it can hold trades. */
export function readSyncRecord(value: unknown): SyncRecord {
  const root = record(value, 'sync record');
  const earlier = record(root['earlier'], 'earlier versions');
  const noted = record(root['noted'], 'noted changes');
  return {
    earlier: {
      trades: readEach(earlier['trades'], readTimes),
      movements: readEach(earlier['movements'], readTimes),
      // Missing before 0.17.0.
      splits: earlier['splits'] === undefined ? {} : readEach(earlier['splits'], readTimes),
      // Missing before 0.18.0.
      assets: earlier['assets'] === undefined ? {} : readEach(earlier['assets'], readTimes),
      valuations: earlier['valuations'] === undefined ? {} : readEach(earlier['valuations'], readTimes),
      assetOrder: earlier['assetOrder'] === undefined ? [] : readTimes(earlier['assetOrder']),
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
  const kind = oneOf(clash['kind'], ['trade', 'movement', 'split', 'asset', 'valuation', 'cash'], 'clash kind');
  if (kind === 'cash') return { kind, keptId: text(clash['keptId'], 'keptId'), otherId: text(clash['otherId'], 'otherId') };
  const shared = { recordId: text(clash['recordId'], 'recordId'), keptAt: readTime(clash['keptAt']), otherAt: readTime(clash['otherAt']) };
  const other = clash['other'];
  if (kind === 'trade') return { kind, ...shared, other: other === null ? null : readVersion(other) };
  if (kind === 'split') return { kind, ...shared, other: other === null ? null : readSplit(other) };
  if (kind === 'asset') return { kind, ...shared, other: other === null ? null : readAsset(other) };
  if (kind === 'valuation') return { kind, ...shared, other: other === null ? null : readValuation(other) };
  return { kind, ...shared, other: other === null ? null : readMovement(other) };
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
