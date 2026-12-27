import { asList, asPrice, asRecord } from './http';
import type { QuoteProviderFactory } from './provider';
import { openReconnectingSocket } from './reconnectingSocket';
import { createSubscriptions } from './subscriptions';

/** Live crypto prices in the coin's quoted currency. Needs no account. Kraken sends a heartbeat every second. */
const URL = 'wss://ws.kraken.com/v2';
const SILENCE_LIMIT = 15_000;

export const createKrakenQuotes: QuoteProviderFactory = (events) => {
  const subscriptions = createSubscriptions((coin) => `${coin.symbol}/${coin.currency}`);

  function request(method: 'subscribe' | 'unsubscribe', symbols: string[]): void {
    if (symbols.length > 0) socket.send({ method, params: { channel: 'ticker', symbol: symbols } });
  }

  function receive(message: unknown): void {
    const { channel, method, success, symbol, data } = asRecord(message);
    if (method === 'subscribe' && success === false) {
      const id = subscriptions.idOf(symbol);
      if (id) events.onNotCovered(id);
      return;
    }
    if (channel !== 'ticker') return;
    for (const ticker of asList(data)) {
      const id = subscriptions.idOf(ticker['symbol']);
      const price = asPrice(ticker['last']);
      if (!id || price === null) continue;
      // `change` is over the last 24 hours. Coins have no closing price, so that is the day's start.
      const previousClose = typeof ticker['change'] === 'number' ? asPrice(price - ticker['change']) : null;
      const sentAt = typeof ticker['timestamp'] === 'string' ? Date.parse(ticker['timestamp']) : NaN;
      events.onSnapshot(id, { price, time: Number.isNaN(sentAt) ? Date.now() : sentAt, previousClose });
    }
  }

  const socket = openReconnectingSocket({
    url: URL,
    silenceLimit: SILENCE_LIMIT,
    onOpen: () => request('subscribe', subscriptions.symbols()),
    onMessage: receive,
    onStatus: events.onStatus,
  });

  return {
    id: 'kraken',
    setInstruments(instruments) {
      const { added, removed } = subscriptions.replace(instruments);
      request('subscribe', added);
      request('unsubscribe', removed);
    },
    stop: () => socket.close(),
  };
};
