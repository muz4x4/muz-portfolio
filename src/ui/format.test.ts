import { expect, it, vi } from 'vitest';
import { formatCash, formatCount, formatDate, formatDateTime, formatMoney, formatMove, formatPercent, formatPrice, formatShortMove, formatUnits, MASK } from './format';

it('rounds money for display only', () => {
  expect(formatMoney(1234.5)).toBe('$1,235');
  expect(formatCash(1234.5)).toBe('$1,234.50');
  expect(formatMoney(-0.4)).toBe('$0');
  expect(formatMoney(1234.5, { isHidden: true })).toBe(`$${MASK}`);
});
it('gives small prices more decimals', () => {
  expect(formatPrice(171.2)).toBe('$171.20');
  expect(formatPrice(0.04512)).toBe('$0.0451');
  expect(formatPrice(100_000.4)).toBe('$100,000');
  expect(formatPrice(100_000.4, '$', { hasCents: true })).toBe('$100,000.40');
  expect(formatPrice(5, 'US$')).toBe('US$5.00');
});
it('shortens large figures for charts', () => {
  expect([950, 12_500, 4_210_000].map(formatCount)).toEqual(['950', '12.5K', '4.21M']);
  expect([12_500, -4_000].map(formatShortMove)).toEqual(['+$12.5K', '−$4K']);
});
it('always shows which way something moved', () => {
  expect(formatMove(12.3)).toBe('+$12');
  expect(formatMove(-12.3)).toBe('−$12');
  expect(formatMove(-0.2)).toBe('$0');
  expect(formatPercent(1.25)).toBe('+1.3%');
  expect(formatPercent(-1.21)).toBe('−1.2%');
  expect(formatPercent(0.01)).toBe('0.0%');
  expect(formatPercent(null)).toBe('–');
});
it('shows whole and part units', () => {
  expect(formatUnits(1500)).toBe('1,500');
  expect(formatUnits(0.12345678)).toBe('0.12345678');
});
it('leaves the style of dates and times to the device', () => {
  const styles = [vi.spyOn(Date.prototype, 'toLocaleDateString'), vi.spyOn(Date.prototype, 'toLocaleTimeString')];
  formatDate('2026-01-31');
  formatDateTime(0);
  expect(styles.flatMap((style) => style.mock.calls.map(([locale]) => locale))).toEqual([undefined, undefined, undefined]);
  vi.restoreAllMocks();
});
