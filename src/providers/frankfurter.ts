import type { DailySeries } from '../domain';
import { asPrice, asRecord, getJson } from './http';
import { ProviderError, type RateHistoryProvider, type RateProvider } from './provider';

/** Daily exchange rates from central banks. Needs no account. */
const REST = 'https://api.frankfurter.dev/v1';

export function createFrankfurter(): RateProvider & RateHistoryProvider {
  return {
    async latest(from, to) {
      const body = asRecord(await getJson(`${REST}/latest?base=${from}&symbols=${to}`));
      const rate = asPrice(asRecord(body['rates'])[to]);
      if (rate === null) throw new ProviderError('not-covered');
      // Published around 4pm in central Europe.
      return { rate, time: Date.parse(`${String(body['date'])}T15:00:00Z`) };
    },
    async daily(from, to, start): Promise<DailySeries> {
      const body = asRecord(await getJson(`${REST}/${start}..?base=${from}&symbols=${to}`));
      const closes = Object.entries(asRecord(body['rates'])).flatMap(([date, rates]) => {
        const close = asPrice(asRecord(rates)[to]);
        return close === null ? [] : [{ date, close }];
      });
      closes.sort((a, b) => a.date.localeCompare(b.date));
      return { currency: to, closes };
    },
  };
}
