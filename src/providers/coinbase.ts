import type { Instrument } from '../domain';
import { asPrice, asRecord, getJson } from './http';
import { pollInTurn } from './pollInTurn';
import type { QuoteProviderFactory } from './provider';

/** Spot crypto prices, asked for every few seconds. Needs no account. Used when Kraken can't help. */
const ROUND = 10_000;

export const createCoinbaseQuotes: QuoteProviderFactory = (events) => {
  async function ask(coin: Instrument): Promise<void> {
    try {
      const body = await getJson(`https://api.coinbase.com/v2/prices/${encodeURIComponent(`${coin.symbol}-${coin.currency}`)}/spot`);
      const price = asPrice(asRecord(asRecord(body)['data'])['amount']);
      if (price !== null) events.onSnapshot(coin.id, { price, time: Date.now(), previousClose: null });
      events.onStatus('live');
    } catch {
      events.onStatus('down');
    }
  }

  const poll = pollInTurn(ask, (count) => ROUND / Math.max(count, 1));
  return { id: 'coinbase', setInstruments: poll.setInstruments, stop: poll.stop };
};
