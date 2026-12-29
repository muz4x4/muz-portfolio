import { describe, expect, it } from 'vitest';
import { deleteAsset, deleteValuation, moveAsset, saveAsset, saveValuation, valuationsOf } from './assets';
import { listUserChanges, putBack } from './brokerTrades';
import { cashNow, dropOverride, typeCash } from './cashRecord';
import { createInstrument } from './instrument';
import { answerClash, countQuestions, dropSetAside, isSamePortfolio, mergeCopies, recordEdit, restoreEverywhere } from './merge';
import {
  addToWatchlist, deleteSplit, deleteTrade, EMPTY_PORTFOLIO, latestCash, moveInWatchlist, removeFromWatchlist, saveMovement, deleteMovement, saveSplit, saveTrade, setCash, setTypedPrice,
} from './portfolio';
import { positionOf } from './portfolioSummary';
import { checkTrades } from './position';
import { splitId } from './splits';
import { EMPTY_SYNC_RECORD, type UserData } from './syncRecord';
import type { Movement, Portfolio, StockSplit, Trade } from './types';

const demo = createInstrument('stock', 'DEMO1', 'Demo Company 1', 'USD');
const other = createInstrument('stock', 'DEMO2', 'Demo Company 2', 'USD');
const third = createInstrument('stock', 'DEMO3', 'Demo Company 3', 'USD');
const NOTHING: UserData = { portfolio: EMPTY_PORTFOLIO, sync: EMPTY_SYNC_RECORD };

const trade = (id: string, more: Partial<Trade> = {}): Trade =>
  ({ id, instrumentId: demo.id, side: 'buy', units: 10, priceEach: 1, totalHome: 10, date: '2026-01-01', reference: null, source: 'typed', enteredAt: 1, ...more });

const edit = (data: UserData, at: number, change: (portfolio: Portfolio) => Portfolio) => recordEdit(data, change(data.portfolio), at);
const save = (data: UserData, at: number, item: Trade) =>
  edit(data, at, (portfolio) => {
    const result = saveTrade(portfolio, [demo, other, third].find(({ id }) => id === item.instrumentId) ?? demo, item);
    if (!result.ok) throw new Error(result.problem);
    return result.portfolio;
  });
const remove = (data: UserData, at: number, id: string) =>
  edit(data, at, (portfolio) => {
    const result = deleteTrade(portfolio, id);
    if (!result.ok) throw new Error(result.problem);
    return result.portfolio;
  });
const cash = (data: UserData, at: number, balance: number) =>
  edit(data, at, (portfolio) => setCash(portfolio, { id: `cash-${at}`, balance, enteredAt: at, note: null }));
const tradeIds = ({ portfolio }: UserData) => portfolio.trades.map(({ id }) => id).sort();
const unitsOf = ({ portfolio }: UserData, id: string) => portfolio.trades.find((item) => item.id === id)?.units;

/** Merges both ways and checks that both devices end up the same. */
function meet(a: UserData, b: UserData): UserData {
  const [first, second] = [mergeCopies(a, b), mergeCopies(b, a)];
  expect(isSamePortfolio(first.portfolio, second.portfolio)).toBe(true);
  expect(first.sync).toEqual(second.sync);
  return first;
}

describe('merging two devices', () => {
  const start = save(NOTHING, 10, trade('a'));

  it('keeps what each device added', () => {
    const merged = meet(save(start, 20, trade('b')), save(start, 21, trade('c', { instrumentId: other.id })));
    expect(tradeIds(merged)).toEqual(['a', 'b', 'c']);
    expect(Object.keys(merged.portfolio.instruments).sort()).toEqual([demo.id, other.id]);
    expect(countQuestions(merged.sync)).toBe(0);
  });

  it('gives a new, empty device everything', () => {
    expect(meet(start, NOTHING).portfolio).toEqual(start.portfolio);
  });

  it('takes the later change without asking when it was built on the earlier one', () => {
    const onPhone = save(start, 20, trade('a', { units: 11 }));
    const onPad = save(mergeCopies(start, onPhone), 30, trade('a', { units: 12 }));
    const merged = meet(onPhone, onPad);
    expect(unitsOf(merged, 'a')).toBe(12);
    expect(merged.sync.clashes).toEqual([]);
  });

  it('is not fooled by a fast clock on the other device', () => {
    const fast = save(start, 9_000, trade('a', { units: 11 }));
    const after = save(mergeCopies(start, fast), 20, trade('a', { units: 12 }));
    expect(unitsOf(meet(fast, after), 'a')).toBe(12);
    const withCash = cash(mergeCopies(start, cash(start, 9_000, 5)), 20, 6);
    expect(latestCash(withCash.portfolio)?.balance).toBe(6);
  });

  it('does not bring back a deleted trade', () => {
    expect(tradeIds(meet(start, remove(start, 20, 'a')))).toEqual([]);
  });

  it('returns the very same data when there is nothing new', () => {
    const later = save(start, 20, trade('b'));
    expect(mergeCopies(later, start)).toBe(later);
    expect(mergeCopies(later, structuredClone(later))).toBe(later);
  });
});

describe('the same trade changed on both devices', () => {
  const start = save(NOTHING, 10, trade('a'));
  const phone = save(start, 20, trade('a', { units: 11 }));
  const pad = save(start, 30, trade('a', { units: 12 }));

  it('uses the later one, keeps the other and asks', () => {
    const merged = meet(phone, pad);
    expect(unitsOf(merged, 'a')).toBe(12);
    expect(merged.sync.clashes).toMatchObject([{ kind: 'trade', recordId: 'a', other: { trade: { units: 11 } } }]);
  });

  it.each([['kept', 12], ['other', 11]] as const)('closes the question on every device once answered: %s', (answer, units) => {
    const merged = meet(phone, pad);
    const [clash] = merged.sync.clashes;
    if (!clash) throw new Error('no clash');
    const answered = answerClash(merged, clash, answer, 40, 'new');
    for (const copy of [merged, phone, pad]) {
      const after = meet(answered, copy);
      expect(unitsOf(after, 'a')).toBe(units);
      expect(countQuestions(after.sync)).toBe(0);
    }
  });

  it('asks when one device deleted what the other changed', () => {
    const merged = meet(phone, remove(start, 30, 'a'));
    expect(tradeIds(merged)).toEqual([]);
    const [clash] = merged.sync.clashes;
    if (!clash) throw new Error('no clash');
    expect(unitsOf(answerClash(merged, clash, 'other', 40, 'new'), 'a')).toBe(11);
    const stillGone = answerClash(merged, clash, 'kept', 40, 'new');
    expect(tradeIds(stillGone)).toEqual([]);
    expect(countQuestions(meet(stillGone, phone).sync)).toBe(0);
  });

  it('does not ask when both made the same change', () => {
    const merged = meet(phone, save(start, 30, trade('a', { units: 11 })));
    expect(merged.sync.clashes).toEqual([]);
  });

  it('spots the clash even after both devices have sent their copies', () => {
    // Each has already sent its own change before seeing the other's.
    const onPhone = mergeCopies(phone, pad);
    const onPad = mergeCopies(pad, phone);
    expect(onPhone.sync.clashes).toHaveLength(1);
    expect(meet(onPhone, onPad).sync.clashes).toHaveLength(1);
  });
});

describe('one trade that reached both devices', () => {
  it('counts once when the reference matches', () => {
    const phone = save(NOTHING, 10, trade('a', { reference: 'demo-7' }));
    const pad = save(NOTHING, 20, trade('b', { reference: ' DEMO-7', enteredAt: 5 }));
    const merged = meet(phone, pad);
    expect(tradeIds(merged)).toEqual(['b']);
    expect(countQuestions(merged.sync)).toBe(0);
    expect(tradeIds(meet(merged, phone))).toEqual(['b']);
  });
  it('asks when the details differ', () => {
    const merged = meet(save(NOTHING, 10, trade('a', { reference: 'R' })), save(NOTHING, 20, trade('b', { reference: 'R', units: 3 })));
    expect(merged.sync.clashes).toMatchObject([{ recordId: 'b', other: { trade: { id: 'b', units: 10 } } }]);
    expect(countQuestions(meet(merged, save(NOTHING, 10, trade('a', { reference: 'R' }))).sync)).toBe(1);
  });
});

describe('a merge that would sell more than is held', () => {
  const start = save(NOTHING, 10, trade('a'));
  const sell = (id: string) => trade(id, { side: 'sell', units: 8, date: '2026-01-02' });
  const merged = meet(save(start, 20, sell('b')), save(start, 30, sell('c')));

  it('sets the later sale aside and keeps it', () => {
    expect(tradeIds(merged)).toEqual(['a', 'b']);
    expect(merged.sync.setAside).toMatchObject([{ trade: { id: 'c' } }]);
  });
  it('lets it in once a missing purchase is added', () => {
    const fixed = save(merged, 40, trade('d'));
    expect(tradeIds(fixed)).toEqual(['a', 'b', 'c', 'd']);
    expect(countQuestions(meet(fixed, merged).sync)).toBe(0);
  });
  it('drops it on every device when the user says so', () => {
    const dropped = dropSetAside(merged, 'c', 40);
    expect(countQuestions(meet(dropped, merged).sync)).toBe(0);
    expect(tradeIds(meet(dropped, merged))).toEqual(['a', 'b']);
  });
});

describe('cash', () => {
  const start = cash(NOTHING, 10, 100);
  it('takes a newer balance without asking', () => {
    const merged = meet(start, cash(start, 20, 90));
    expect(latestCash(merged.portfolio)?.balance).toBe(90);
    expect(countQuestions(merged.sync)).toBe(0);
  });
  it('asks when both devices set a different balance', () => {
    const merged = meet(cash(start, 20, 90), cash(start, 30, 80));
    expect(latestCash(merged.portfolio)?.balance).toBe(80);
    const [clash] = merged.sync.clashes;
    if (!clash) throw new Error('no clash');
    const answered = answerClash(merged, clash, 'other', 40, 'new');
    expect(latestCash(answered.portfolio)?.balance).toBe(90);
    expect(countQuestions(meet(answered, merged).sync)).toBe(0);
  });
  it('does not ask when both set the same balance', () => {
    expect(countQuestions(meet(cash(start, 20, 90), cash(start, 30, 90)).sync)).toBe(0);
  });
});

describe('watchlist and typed prices', () => {
  const start = edit(NOTHING, 10, (p) => addToWatchlist(addToWatchlist(p, demo), other));
  it('takes the newer list, including what it removed', () => {
    expect(meet(start, edit(start, 20, (p) => removeFromWatchlist(p, demo.id))).portfolio.watchlist).toEqual([other.id]);
  });
  it('drops nothing when both devices changed it', () => {
    const moved = edit(start, 30, (p) => moveInWatchlist(p, other.id, -1));
    const merged = meet(edit(start, 20, (p) => addToWatchlist(p, third)), moved);
    expect(merged.portfolio.watchlist).toEqual([other.id, demo.id, third.id]);
    expect(mergeCopies(merged, moved)).toBe(merged);
  });
  it('takes the newer typed price', () => {
    const a = edit(start, 20, (p) => setTypedPrice(p, demo.id, { price: 1, enteredAt: 20 }));
    const b = edit(start, 30, (p) => setTypedPrice(p, demo.id, { price: 2, enteredAt: 30 }));
    expect(meet(a, b).portfolio.typedPrices[demo.id]?.price).toBe(2);
  });
});

describe('restoring a backup on every device', () => {
  const old = cash(save(NOTHING, 10, trade('a')), 11, 100);
  const now = cash(save(remove(old, 20, 'a'), 21, trade('b', { units: 5 })), 22, 50);
  const restored = restoreEverywhere(now, old.portfolio, 30);

  it('is not undone by a device that still has the newer data', () => {
    const merged = meet(restored, now);
    expect(tradeIds(merged)).toEqual(['a']);
    expect(latestCash(merged.portfolio)?.balance).toBe(100);
    expect(countQuestions(merged.sync)).toBe(0);
  });
  it('keeps a trade added on another device that had not heard of the restore', () => {
    expect(tradeIds(meet(restored, save(now, 25, trade('c'))))).toEqual(['a', 'c']);
  });
});

describe('money in and out', () => {
  const movement = (id: string, more: Partial<Movement> = {}): Movement =>
    ({ id, kind: 'money-in', amount: 100, date: '2026-01-01', note: null, reference: null, source: 'typed', enteredAt: 1, ...more });
  const put = (data: UserData, at: number, item: Movement) => edit(data, at, (portfolio) => saveMovement(portfolio, item));
  const ids = ({ portfolio }: UserData) => portfolio.movements.map(({ id }) => id).sort();
  const start = put(NOTHING, 10, movement('a'));

  it('keeps what each device added, and doesn’t bring back what was deleted', () => {
    expect(ids(meet(put(start, 20, movement('b')), put(start, 21, movement('c'))))).toEqual(['a', 'b', 'c']);
    expect(ids(meet(start, edit(start, 20, (p) => deleteMovement(p, 'a'))))).toEqual([]);
  });
  it('asks when both devices changed one, and either answer closes it', () => {
    const [phone, pad] = [put(start, 20, movement('a', { amount: 110 })), put(start, 30, movement('a', { amount: 120 }))];
    const merged = meet(phone, pad);
    expect(merged.portfolio.movements[0]?.amount).toBe(120);
    const [clash] = merged.sync.clashes;
    if (!clash) throw new Error('no clash');
    const answered = answerClash(merged, clash, 'other', 40, 'new');
    expect(meet(answered, pad)).toMatchObject({ portfolio: { movements: [{ amount: 110 }] }, sync: { clashes: [] } });
  });
  it('counts one payment once when a typed copy and a file’s have the same reference', () => {
    const file = movement('ig:900:100', { reference: '900', source: 'file' });
    expect(ids(meet(put(NOTHING, 10, file), put(NOTHING, 20, movement('mine', { reference: '900' }))))).toHaveLength(1);
    // The file's own two are two payments.
    const both = put(put(NOTHING, 10, file), 11, movement('ig:900:100:2', { reference: '900', source: 'file' }));
    expect(ids(meet(both, NOTHING))).toHaveLength(2);
  });
  it('doesn’t ask about a payment that one device read from a statement and the other from a file', () => {
    const [file, statement] = [movement('ig:10000900:100', { reference: '10000900', source: 'file' }), movement('ig:10000900:100', { reference: '210000900', source: 'file' })];
    expect(countQuestions(meet(put(NOTHING, 10, file), put(NOTHING, 20, statement)).sync)).toBe(0);
  });
});

describe('a broker’s record of a trade', () => {
  it('outranks a typed one without asking, whichever came later', () => {
    const typed = save(NOTHING, 20, trade('mine', { reference: 'R1', units: 9 }));
    const file = save(NOTHING, 10, trade('ig:R1', { reference: 'R1', source: 'file' }));
    const merged = meet(typed, file);
    expect(merged.portfolio.trades).toMatchObject([{ id: 'ig:R1', units: 10 }]);
    expect(countQuestions(merged.sync)).toBe(0);
  });
  it('in full outranks a statement’s short copy of the same trade', () => {
    const statement = save(NOTHING, 20, trade('statement:1', { reference: '1001~1001', source: 'file' }));
    const history = save(NOTHING, 10, trade('ig:1', { reference: 'DEMO1:2221001~1001', source: 'file' }));
    const merged = meet(statement, history);
    expect(tradeIds(merged)).toEqual(['ig:1']);
    expect(countQuestions(merged.sync)).toBe(0);
  });
});

describe('things taken back with Undo', () => {
  const start = cash(NOTHING, 10, 100);
  it('carries an override and its removal to the other device', () => {
    const records = edit(start, 11, (p) => ({ ...saveMovement(p, { id: 'm', kind: 'money-in', amount: 50, date: '2026-01-01', note: null, reference: null, source: 'file', enteredAt: 1 }), cashFileOn: '2026-01-02' }));
    const override = (data: UserData, at: number, balance: number) => edit(data, at, (p) => typeCash(p, { id: `o${at}`, balance, enteredAt: at, note: null }));
    const on = meet(records, override(records, 20, 45));
    expect(cashNow(on.portfolio)).toMatchObject({ balance: 45, source: 'override' });
    const changed = override(on, 30, 40);
    expect(cashNow(meet(on, changed).portfolio)?.balance).toBe(40);
    const off = meet(changed, edit(changed, 40, dropOverride));
    expect(cashNow(off.portfolio)).toMatchObject({ balance: 50, source: 'records' });

    const asked = meet(override(records, 20, 45), override(records, 21, 44));
    const [clash] = asked.sync.clashes;
    if (!clash) throw new Error('Two overrides should be a question.');
    const answered = answerClash(asked, clash, 'other', 30, 'answer');
    expect(cashNow(answered.portfolio)).toMatchObject({ balance: 45, source: 'override' });
    expect(countQuestions(answered.sync)).toBe(0);
    expect(cashNow(edit(answered, 40, dropOverride).portfolio)?.source).toBe('records');
  });
  it('does not bring back an undone cash balance', () => {
    const after = cash(start, 20, 90);
    const undone = edit(after, 30, () => start.portfolio);
    expect(latestCash(meet(undone, after).portfolio)?.balance).toBe(100);
    const redone = edit(undone, 40, () => after.portfolio);
    expect(latestCash(meet(redone, undone).portfolio)?.balance).toBe(90);
  });
  it('does not bring back an undone price', () => {
    const watched = edit(start, 11, (p) => addToWatchlist(p, demo));
    const priced = edit(watched, 20, (p) => setTypedPrice(p, demo.id, { price: 2, enteredAt: 20 }));
    const undone = edit(priced, 30, () => watched.portfolio);
    expect(meet(undone, priced).portfolio.typedPrices).toEqual({});
    const again = edit(undone, 40, (p) => setTypedPrice(p, demo.id, { price: 3, enteredAt: 40 }));
    expect(meet(again, priced).portfolio.typedPrices[demo.id]?.price).toBe(3);
  });
});

describe('a share split', () => {
  const split = (data: UserData, at: number, date: string, newUnits: number, oldUnits = 1) => edit(data, at, (p) => {
    const item: StockSplit = { id: splitId(demo.id, date), instrumentId: demo.id, date, newUnits, oldUnits, enteredAt: at };
    const result = saveSplit(p, item);
    if (!result.ok) throw new Error(result.problem);
    return result.portfolio;
  });
  const start = save(NOTHING, 10, trade('a'));
  const held = ({ portfolio }: UserData) => positionOf(portfolio, demo.id).units;

  it('entered on both devices counts once, without a question', () => {
    const merged = meet(split(start, 20, '2026-02-02', 10), split(start, 21, '2026-02-02', 10));
    expect([held(merged), countQuestions(merged.sync)]).toEqual([100, 0]);
  });
  it('entered a day apart on two devices counts once too', () => {
    const merged = meet(split(start, 20, '2026-02-02', 10), split(start, 21, '2026-02-03', 10));
    expect([held(merged), countQuestions(merged.sync)]).toEqual([100, 0]);
  });
  it.each(['2026-02-02', '2026-02-03'])('of two different sizes is a question, and either answer works: %s', (date) => {
    const asked = meet(split(start, 20, '2026-02-02', 10), split(start, 21, date, 1, 2));
    expect(held(asked)).toBe(5);
    const [clash] = asked.sync.clashes;
    if (clash?.kind !== 'split') throw new Error('Two sizes should be a question.');
    expect(held(meet(answerClash(asked, clash, 'kept', 30, 'x'), asked))).toBe(5);
    const other = meet(answerClash(asked, clash, 'other', 30, 'x'), asked);
    expect([held(other), countQuestions(other.sync)]).toEqual([100, 0]);
  });
  it('deleted on one device is deleted on both, and a sale that needed it is set aside, not lost', () => {
    const after = split(start, 20, '2026-02-02', 10);
    const deleted = edit(after, 30, (p) => {
      const result = deleteSplit(p, splitId(demo.id, '2026-02-02'));
      return result.ok ? result.portfolio : p;
    });
    expect(held(meet(after, deleted))).toBe(10);
    const sold = save(after, 31, trade('b', { side: 'sell', units: 60, date: '2026-02-10' }));
    const merged = meet(deleted, sold);
    expect(merged.sync.setAside.map((item) => item.trade.id)).toEqual(['b']);
    expect(held(meet(split(merged, 40, '2026-02-02', 10), merged))).toBe(40);
  });
  it('added on one device counts once when the other has loaded the broker’s sale and new buy for it', () => {
    const { units } = start.portfolio.trades[0] ?? { units: 0 };
    const loaded = save(save(start, 21, trade('in', { units: units * 10, date: '2026-02-02' })), 22, trade('out', { side: 'sell', units, date: '2026-02-02' }));
    const merged = meet(split(start, 20, '2026-02-02', 10), loaded);
    expect([held(merged), merged.sync.setAside]).toEqual([units * 10, []]);
  });
  it('comes back with a backup restored everywhere', () => {
    const after = split(start, 20, '2026-02-02', 10);
    expect(held(meet(restoreEverywhere(after, start.portfolio, 30), after))).toBe(10);
    expect(held(meet(restoreEverywhere(start, after.portfolio, 30), start))).toBe(100);
  });
});

describe('assets and their valuations', () => {
  const named = (data: UserData, at: number, id: string, name: string) => edit(data, at, (p) => {
    const result = saveAsset(p, { id, name, enteredAt: 1 });
    if (!result.ok) throw new Error(result.problem);
    return result.portfolio;
  });
  const valued = (data: UserData, at: number, id: string, value: number, date = '2026-01-01', assetId = 'car') =>
    edit(data, at, (p) => saveValuation(p, { id, assetId, date, value, comment: null, enteredAt: at }));
  const begin = valued(named(NOTHING, 10, 'car', 'Car'), 11, 'v1', 100);
  const values = ({ portfolio }: UserData) => valuationsOf(portfolio, 'car').map(({ value }) => value);
  const drop = (data: UserData, at: number) => edit(data, at, (p) => deleteAsset(p, 'car'));

  it('keep what each device added, without a question', () => {
    const merged = meet(valued(begin, 20, 'v2', 90, '2026-02-01'), valued(named(begin, 21, 'van', 'Van'), 22, 'v3', 80, '2026-03-01'));
    expect(values(merged)).toEqual([100, 90, 80]);
    expect(merged.portfolio.assets.map(({ name }) => name).sort()).toEqual(['Car', 'Van']);
    expect(countQuestions(merged.sync)).toBe(0);
  });
  it('do not come back once deleted', () => {
    expect(values(meet(begin, edit(begin, 20, (p) => deleteValuation(p, 'v1'))))).toEqual([]);
    expect(meet(begin, drop(begin, 20)).portfolio.assets).toEqual([]);
  });
  it.each([['kept', 95], ['other', 90]] as const)('ask when one valuation was changed on both, and take either answer: %s', (answer, value) => {
    const asked = meet(valued(begin, 20, 'v1', 90), valued(begin, 21, 'v1', 95));
    const [clash] = asked.sync.clashes;
    if (!clash) throw new Error('No question');
    const answered = meet(answerClash(asked, clash, answer, 30, 'x'), asked);
    expect(values(answered)).toEqual([value]);
    expect(answered.sync.clashes).toEqual([]);
  });
  it.each([[20, 25], [25, 20]])('ask when one device deleted an asset that the other valued, and lose none of its history: %i, %i', (deletedAt, valuedAt) => {
    const asked = meet(drop(begin, deletedAt), valued(begin, valuedAt, 'v2', 90, '2026-02-01'));
    const [clash] = asked.sync.clashes;
    if (clash?.kind !== 'asset') throw new Error('No question');
    const isHere = asked.portfolio.assets.length === 1;
    expect(isHere).toBe(valuedAt > deletedAt);
    expect(values(meet(answerClash(asked, clash, isHere ? 'kept' : 'other', 30, 'x'), asked))).toEqual([100, 90]);
    expect(answerClash(asked, clash, isHere ? 'other' : 'kept', 30, 'x').portfolio.assets).toEqual([]);
  });
  it('take the newer order, and drop nothing when both changed it', () => {
    const two = named(begin, 12, 'van', 'Van');
    const moved = edit(two, 20, (p) => moveAsset(p, 'van', -1));
    expect(meet(two, moved).portfolio.assetOrder).toEqual(['van', 'car']);
    const more = edit(named(two, 21, 'bike', 'Bike'), 22, (p) => moveAsset(p, 'bike', 1));
    expect([...meet(moved, more).portfolio.assetOrder].sort()).toEqual(['bike', 'car', 'van']);
  });
  it('come back with a backup restored everywhere', () => {
    const deleted = drop(valued(begin, 20, 'v1', 5), 21);
    const merged = meet(restoreEverywhere(deleted, begin.portfolio, 30), deleted);
    expect(merged.portfolio.assets).toHaveLength(1);
    expect(values(merged)).toEqual([100]);
  });
});

describe('what a broker’s file gave', () => {
  const start = save(NOTHING, 10, trade('a', { source: 'file' }));
  const back = (data: UserData, at: number) => edit(data, at, (p) => {
    const result = putBack(p, 'a');
    if (!result.ok) throw new Error(result.problem);
    return result.portfolio;
  });
  it('reaches the other device with a correction, and goes again when it is put back', () => {
    const corrected = meet(start, save(start, 20, trade('a', { source: 'file', units: 12 })));
    expect(corrected.portfolio.trades[0]).toMatchObject({ units: 12, original: { units: 10 } });
    const after = meet(corrected, back(corrected, 30));
    expect([unitsOf(after, 'a'), listUserChanges(after.portfolio)]).toEqual([10, []]);
  });
  it('is kept for a deleted trade, so either device can put it back', () => {
    const deleted = meet(start, remove(start, 20, 'a'));
    expect(listUserChanges(deleted.portfolio)).toMatchObject([{ broker: { units: 10 }, yours: null }]);
    const after = meet(deleted, back(deleted, 30));
    expect([unitsOf(after, 'a'), after.portfolio.removedTrades]).toEqual([10, {}]);
  });
  it('comes with a backup restored everywhere', () => {
    const deleted = remove(start, 20, 'a');
    expect(restoreEverywhere(start, deleted.portfolio, 30).portfolio.removedTrades).toHaveProperty('a');
    expect(meet(restoreEverywhere(deleted, start.portfolio, 30), deleted).portfolio.removedTrades).toEqual({});
  });
});

describe('a broker’s files', () => {
  const load = (data: UserData, at: number, cashFileOn: string | null, id = demo.id) =>
    edit(data, at, (p) => ({ ...addToWatchlist(addToWatchlist(p, demo), other), cashFileOn, brokerNames: { 'Demo Company': id } }));
  it('reach as far as the further of two loaded apart', () => {
    expect(meet(load(NOTHING, 10, '2026-02-01'), load(NOTHING, 20, '2026-01-01')).portfolio.cashFileOn).toBe('2026-02-01');
  });
  it('go back when a load is undone', () => {
    const first = load(NOTHING, 10, '2026-01-01');
    const second = load(first, 20, '2026-02-01');
    expect(meet(edit(second, 30, () => first.portfolio), second).portfolio.cashFileOn).toBe('2026-01-01');
  });
  it('use the ticker chosen last for a name', () => {
    const first = load(NOTHING, 10, null);
    expect(meet(load(first, 20, null, other.id), first).portfolio.brokerNames).toEqual({ 'Demo Company': other.id });
  });
});

/** Random edits on three devices that meet at random. A fixed seed, so a failure repeats. */
describe('any order of edits and meetings', () => {
  const random = (seed: number) => () => {
    seed = (seed * 1_103_515_245 + 12_345) % 2 ** 31;
    return seed / 2 ** 31;
  };

  it.each(Array.from({ length: 150 }, (_, index) => index + 1))('ends the same on every device, with nothing lost: %i', (seed) => {
    const next = random(seed);
    const pick = (count: number) => Math.floor(next() * count);
    const clocks = [0, 7, -5];
    const devices = [NOTHING, NOTHING, NOTHING];
    /** Where Undo would go back to. A merge clears it, as in the app. */
    const undoTo: (UserData | undefined)[] = [];
    const added = new Set<string>();
    const deleted = new Set<string>();

    for (let step = 1; step <= 60; step += 1) {
      const index = pick(3);
      const at = 1_000 + step * 3 + (clocks[index] ?? 0);
      const data = devices[index] ?? NOTHING;
      const known = data.portfolio.trades[pick(Math.max(1, data.portfolio.trades.length))];
      const instrument = [demo, other][pick(2)] ?? demo;
      const action = pick(19);
      devices[index] = edit(data, at, (portfolio) => {
        if (action <= 2) {
          const item = trade(`t${step}`, { instrumentId: instrument.id, side: pick(2) ? 'buy' : 'sell', units: 1 + pick(9), date: `2026-01-0${1 + pick(9)}`, enteredAt: step, reference: pick(3) ? null : `R${pick(4)}`, source: pick(3) ? 'typed' : 'file' });
          const result = saveTrade(portfolio, instrument, item);
          if (result.ok) added.add(item.id);
          return result.ok ? result.portfolio : portfolio;
        }
        if (action === 3 && known) {
          const result = saveTrade(portfolio, portfolio.instruments[known.instrumentId] ?? demo, { ...known, units: 1 + pick(9) });
          return result.ok ? result.portfolio : portfolio;
        }
        if (action === 4 && known) {
          const result = deleteTrade(portfolio, known.id);
          if (result.ok) deleted.add(known.id);
          return result.ok ? result.portfolio : portfolio;
        }
        if (action === 5) return setCash(portfolio, { id: `c${step}`, balance: pick(5), enteredAt: at, note: null });
        if (action === 12) return pick(3) ? typeCash(portfolio, { id: `o${step}`, balance: pick(5), enteredAt: at, note: null }) : dropOverride(portfolio);
        if (action === 6) return pick(2) ? addToWatchlist(portfolio, third) : removeFromWatchlist(portfolio, third.id);
        if (action === 9) return saveMovement(portfolio, { id: pick(2) ? `m${pick(4)}` : `ig:${step}`, kind: pick(2) ? 'money-in' : 'other', amount: pick(3), date: '2026-01-01', note: null, reference: pick(2) ? `r${pick(3)}` : null, source: 'typed', enteredAt: step });
        if (action === 10) return pick(2) ? setTypedPrice(portfolio, other.id, { price: pick(5), enteredAt: at }) : { ...portfolio, cashFileOn: `2026-01-0${1 + pick(5)}`, brokerNames: { name: [demo, other][pick(2)]?.id ?? '' } };
        if (action === 13) {
          const date = `2026-01-${String(1 + pick(28)).padStart(2, '0')}`;
          const size = 1 + pick(3);
          const result = saveSplit(portfolio, { id: splitId(instrument.id, date), instrumentId: instrument.id, date, newUnits: pick(2) ? size + 1 : 1, oldUnits: size, enteredAt: at });
          return result.ok ? result.portfolio : portfolio;
        }
        if (action === 14) {
          const result = deleteSplit(portfolio, portfolio.splits[pick(Math.max(1, portfolio.splits.length))]?.id ?? '');
          return result.ok ? result.portfolio : portfolio;
        }
        if (action === 15) {
          // A broker's record of a split, sometimes with part of a unit left over, or with another device's trades in between.
          const { units } = positionOf(portfolio, instrument.id);
          const ratio = pick(2) ? 2 + pick(2) : 1 / (2 + pick(2));
          const bought = Math.floor(units * ratio);
          if (bought < 1) return portfolio;
          const day = 5 + pick(9);
          const row = { instrumentId: instrument.id, source: 'file' as const, enteredAt: step };
          const out = trade(`t${step}`, { ...row, side: 'sell', units, totalHome: units * 10, date: `2026-01-${String(day).padStart(2, '0')}` });
          const back = trade(`t${step}b`, { ...row, units: bought, totalHome: (bought / ratio) * 10, date: `2026-01-${String(day + pick(3)).padStart(2, '0')}` });
          const sold = saveTrade(portfolio, instrument, out);
          const both = sold.ok ? saveTrade(sold.portfolio, instrument, back) : sold;
          if (!both.ok) return portfolio;
          added.add(out.id).add(back.id);
          const split = saveSplit(both.portfolio, { id: splitId(instrument.id, out.date), instrumentId: instrument.id, date: `2026-01-${String(day + pick(4) - 2).padStart(2, '0')}`, newUnits: Math.max(1, ratio), oldUnits: Math.max(1, Math.round(1 / ratio)), enteredAt: at });
          return pick(3) && split.ok ? split.portfolio : both.portfolio;
        }
        if (action >= 16) {
          const { assets, valuations } = portfolio;
          const asset = assets[pick(Math.max(1, assets.length))];
          const act = pick(6);
          if (!asset || act === 0) {
            const result = saveAsset(portfolio, { id: `a${pick(3)}`, name: `Demo asset ${pick(5)}`, enteredAt: step });
            return result.ok ? result.portfolio : portfolio;
          }
          if (act === 1) return moveAsset(portfolio, asset.id, pick(3) - 1);
          if (act === 2) return pick(2) ? deleteAsset(portfolio, asset.id) : deleteValuation(portfolio, valuations[pick(Math.max(1, valuations.length))]?.id ?? '');
          return saveValuation(portfolio, { id: `v${pick(5)}`, assetId: asset.id, date: `2026-01-0${1 + pick(9)}`, value: pick(5), comment: pick(2) ? 'Demo' : null, enteredAt: step });
        }
        if (action === 11) return undoTo[index]?.portfolio ?? portfolio;
        return portfolio;
      });
      undoTo[index] = action >= 7 && action <= 8 ? undefined : data;
      if (action >= 7 && action <= 8) devices[index] = mergeCopies(devices[index] ?? NOTHING, devices[pick(3)] ?? NOTHING);
      expect(checkTrades((devices[index]?.portfolio.trades ?? []).filter(({ instrumentId }) => instrumentId === demo.id), devices[index]?.portfolio.splits ?? [])).toBeNull();
    }

    for (let round = 0; round < 4; round += 1) {
      for (const [a, b] of [[0, 1], [1, 2], [2, 0]] as const) devices[a] = mergeCopies(devices[a] ?? NOTHING, devices[b] ?? NOTHING);
    }
    const [first = NOTHING, second = NOTHING, last = NOTHING] = devices;
    expect(isSamePortfolio(first.portfolio, second.portfolio)).toBe(true);
    expect(isSamePortfolio(first.portfolio, last.portfolio)).toBe(true);
    expect(first.sync).toEqual(second.sync);
    expect(first.sync).toEqual(last.sync);
    // Settled means settled: meeting again changes nothing.
    expect(mergeCopies(first, second)).toBe(first);

    const joined = Object.keys(first.portfolio.changes.deletedTrades).filter((id) => !deleted.has(id));
    const present = new Set([...tradeIds(first), ...first.sync.setAside.map((item) => item.trade.id), ...joined]);
    for (const id of added) if (!deleted.has(id)) expect(present).toContain(id);
  });
});
