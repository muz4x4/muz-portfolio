import type { Instrument, PricePoint } from '../domain';
import { asList, asPrice, asRecord, getJson } from './http';
import { pollInTurn } from './pollInTurn';
import { ProviderError, type QuoteProviderFactory, type SymbolSearch } from './provider';
import { openReconnectingSocket } from './reconnectingSocket';
import { createSubscriptions } from './subscriptions';

/**
 * Live US stock trades, plus each stock's previous close. The free plan allows
 * 60 requests a minute and 50 live symbols, so one request every 1.2 seconds is safe.
 */
const REST = 'https://finnhub.io/api/v1';
const REQUEST_GAP = 1_200;
/** While trades are streaming, each stock is still checked this often, for its previous close. */
const CALM_ROUND = 120_000;
/** Finnhub pings about once a minute when no stock is trading. */
const SILENCE_LIMIT = 150_000;

export function createFinnhubQuotes(key: string): QuoteProviderFactory {
  return (events) => {
    const subscriptions = createSubscriptions((stock) => stock.symbol);
    let isStreaming = false;
    const answered = new Set<string>();

    function receive(message: unknown): void {
      const { type, data } = asRecord(message);
      if (type !== 'trade') return;
      const newest = new Map<string, PricePoint>();
      for (const trade of asList(data)) {
        const id = subscriptions.idOf(trade['s']);
        const price = asPrice(trade['p']);
        const time = asPrice(trade['t']);
        if (id && price !== null && time !== null) newest.set(id, { price, time });
      }
      newest.forEach((trade, id) => events.onTrade(id, trade));
    }

    async function ask(stock: Instrument): Promise<void> {
      try {
        const body = asRecord(await getJson(`${REST}/quote?symbol=${encodeURIComponent(stock.symbol)}&token=${encodeURIComponent(key)}`));
        const price = asPrice(body['c']);
        const time = asPrice(body['t']);
        if (price === null || time === null) events.onNotCovered(stock.id);
        else events.onSnapshot(stock.id, { price, time: time * 1000, previousClose: asPrice(body['pc']) });
        answered.add(stock.id);
      } catch (error) {
        if (!(error instanceof ProviderError)) throw error;
        if (error.reason === 'not-covered') {
          events.onNotCovered(stock.id);
          answered.add(stock.id);
        } else if (error.reason === 'key-refused') {
          events.onKeyRefused();
          provider.stop();
        }
      }
    }

    const poll = pollInTurn(ask, (count) =>
      isStreaming && answered.size >= count ? Math.max(REQUEST_GAP, CALM_ROUND / count) : REQUEST_GAP,
    );
    const socket = openReconnectingSocket({
      url: `wss://ws.finnhub.io?token=${encodeURIComponent(key)}`,
      silenceLimit: SILENCE_LIMIT,
      onOpen: () => subscriptions.symbols().forEach((symbol) => socket.send({ type: 'subscribe', symbol })),
      onMessage: receive,
      onStatus(status) {
        isStreaming = status === 'live';
        events.onStatus(status);
      },
    });

    const provider = {
      id: 'finnhub',
      setInstruments(instruments: readonly Instrument[]) {
        const { added, removed } = subscriptions.replace(instruments);
        added.forEach((symbol) => socket.send({ type: 'subscribe', symbol }));
        removed.forEach((symbol) => socket.send({ type: 'unsubscribe', symbol }));
        poll.setInstruments(instruments);
      },
      stop() {
        poll.stop();
        socket.close();
      },
    };
    return provider;
  };
}

export function createFinnhubSearch(key: string): SymbolSearch {
  return {
    async search(text) {
      const body = asRecord(await getJson(`${REST}/search?q=${encodeURIComponent(text)}&exchange=US&token=${encodeURIComponent(key)}`));
      return asList(body['result'])
        .map((match) => ({ symbol: String(match['symbol'] ?? ''), name: titleCase(String(match['description'] ?? '')), type: String(match['type'] ?? '') }))
        .filter((match) => match.symbol !== '')
        .slice(0, 20);
    },
  };
}

/** Throws a ProviderError if the key doesn't work. */
export async function testFinnhubKey(key: string): Promise<void> {
  const body = asRecord(await getJson(`${REST}/quote?symbol=AAPL&token=${encodeURIComponent(key)}`));
  if (asPrice(body['c']) === null) throw new ProviderError('unreachable');
}

/** Finnhub sends names in capitals. */
function titleCase(name: string): string {
  return name.toLowerCase().replace(/(^|[\s\-&.(])\p{L}/gu, (letter) => letter.toUpperCase());
}
