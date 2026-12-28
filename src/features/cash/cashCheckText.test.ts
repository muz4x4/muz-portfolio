import { describe, expect, it } from 'vitest';
import type { CashCheck } from '../../domain';
import { describeCashCheck } from './cashCheckText';

const check: CashCheck = { workedOut: 1000, outBy: 12.34, fileOn: '2026-01-03', freshness: 'ageing' };
const today = '2026-01-15';

describe('describeCashCheck', () => {
  it('gives the exact amount, which way it is out, and how old the file is', () => {
    expect(describeCashCheck(check, today, false)).toMatchObject({ gap: 'A$12.34', compared: 'more than your files say', source: 'your files', fileAge: '12 days old' });
    expect(describeCashCheck({ ...check, outBy: -1000 }, today, false)).toMatchObject({ gap: 'A$1,000.00', compared: 'less than your files say' });
  });
  it('says when it matches, and nothing where no balance was entered', () => {
    expect(describeCashCheck({ ...check, outBy: 0 }, today, false)).toMatchObject({ gap: null, isMatch: true });
    expect(describeCashCheck({ ...check, outBy: null }, today, false)).toMatchObject({ gap: null, isMatch: false });
  });
  it('hides the amounts', () => {
    expect(describeCashCheck(check, today, true)).toMatchObject({ gap: 'A$••••', workedOut: 'A$••••' });
  });
  it.each([['2026-01-03', 'up to date'], ['2026-01-04', '1 day old'], ['2026-01-02', 'up to date']])('on %s calls the file %s', (day, fileAge) => {
    expect(describeCashCheck(check, day, false).fileAge).toBe(fileAge);
  });
  it('doesn’t mention files when the records were typed', () => {
    expect(describeCashCheck({ ...check, fileOn: null, freshness: null }, today, false)).toMatchObject({ compared: 'more than your records say', source: 'your records', fileAge: null });
  });
  it('takes room on Home only when something needs doing', () => {
    const shows = (change: Partial<CashCheck>) => describeCashCheck({ ...check, ...change }, today, false).needsAttention;
    expect(shows({ freshness: 'fresh', outBy: 0 })).toBe(false);
    expect(shows({ freshness: 'fresh', outBy: 0.01 })).toBe(true);
    expect(shows({ freshness: 'old', outBy: 0 })).toBe(true);
    expect(shows({ freshness: null, outBy: 0 })).toBe(false);
  });
  it('offers its figure only when that would change something and could be right', () => {
    const offers = (change: Partial<CashCheck>) => describeCashCheck({ ...check, ...change }, today, false).canUse;
    expect(offers({})).toBe(true);
    expect(offers({ outBy: null })).toBe(true);
    expect(offers({ outBy: 0 })).toBe(false);
    expect(offers({ workedOut: -5 })).toBe(false);
  });
});
