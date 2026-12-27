import { describe, expect, it, vi } from 'vitest';
import type { DailySeries } from '../domain';
import type { ProviderSet } from '../providers';
import { createMemoryHistoryCache } from '../storage';
import { createExchangeRates } from './exchangeRates';

const past: DailySeries = { currency: 'AUD', closes: [{ date: '2026-01-05', close: 1.5 }, { date: '2026-01-06', close: 1.6 }] };
const now = () => new Date(2026, 0, 8, 12).getTime();
const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

function setUp(latest: ProviderSet['rates'][number]['latest'][]) {
  const daily = vi.fn().mockResolvedValue(past);
  const rates = createExchangeRates({ rates: latest.map((fn) => ({ latest: fn })), rateHistory: { daily } }, createMemoryHistoryCache(), now);
  return { rates, daily };
}

describe('exchange rates', () => {
  it('needs no rate for the home currency', () => {
    const { rates } = setUp([]);
    expect(rates.rateOf('AUD')).toBe(1);
    expect(rates.rateOn('AUD', '2020-01-01')).toBe(1);
  });

  it('is null until a rate arrives, never 1 or 0', () => {
    expect(setUp([]).rates.rateOf('USD')).toBeNull();
  });

  it('falls back to the next source', async () => {
    const { rates } = setUp([vi.fn().mockRejectedValue(new Error('no')), vi.fn().mockResolvedValue({ rate: 1.7, time: 5 })]);
    await rates.refresh(['USD']);
    expect(rates.rateOf('USD')).toBe(1.7);
  });

  it('uses the last known daily rate when every source fails', async () => {
    const { rates } = setUp([vi.fn().mockRejectedValue(new Error('no'))]);
    await rates.refresh(['USD']);
    await settled();
    expect(rates.rateOf('USD')).toBe(1.6);
  });

  it('gives past rates, using the day before for a weekend', async () => {
    const { rates } = setUp([]);
    await rates.refresh(['USD']);
    expect(rates.rateOn('USD', '2026-01-05')).toBe(1.5);
    expect(rates.rateOn('USD', '2026-01-10')).toBe(1.6);
    expect(rates.rateOn('USD', '2025-01-01')).toBeNull();
  });
});
