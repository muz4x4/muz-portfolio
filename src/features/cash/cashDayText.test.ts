import { describe, expect, it } from 'vitest';
import { createInstrument, type Movement, type Trade } from '../../domain';
import { describeCashDay } from './cashDayText';

const one = createInstrument('stock', 'DEMO1', 'Demo Company 1', 'USD');
const trade = (side: Trade['side']): Trade => ({
  id: side, instrumentId: one.id, side, units: 1, priceEach: 1, totalHome: 1, date: '2026-01-01', reference: null, source: 'file', enteredAt: 1,
});
const move = (kind: Movement['kind']): Movement => ({ id: kind, kind, amount: 1, date: '2026-01-01', note: 'Private', reference: null, source: 'file', enteredAt: 1 });
const describeDay = (trades: Trade[], movements: Movement[]) => describeCashDay({ trades, movements }, { [one.id]: one });

describe('describeCashDay', () => {
  it('names what changed cash', () => {
    expect(describeDay([trade('buy')], [])).toBe('Bought DEMO1');
    expect(describeDay([trade('sell')], [move('money-out')])).toBe('Sold DEMO1 and Money out');
  });
  it('says each thing once, and counts the rest', () => {
    expect(describeDay([trade('buy'), trade('buy')], [])).toBe('Bought DEMO1');
    expect(describeDay([trade('buy'), trade('sell')], [move('dividend'), move('other')])).toBe('Bought DEMO1, Sold DEMO1 and 2 more');
  });
});
