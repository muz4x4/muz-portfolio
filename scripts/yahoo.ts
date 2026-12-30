/** Prices and headlines from Yahoo. It needs no account, but nobody promises that this keeps working. Only symbols are sent. */
import type { Headline } from './insightsFigures.ts';

export interface Chart {
  meta: {
    currency: string;
    regularMarketPrice: number;
    regularMarketTime: number;
    exchangeTimezoneName: string;
    currentTradingPeriod: { regular: { start: number; end: number } };
  };
  timestamp: number[];
  indicators: { quote: [{ close: (number | null)[] }] };
}

export const isRate = (symbol: string) => symbol.includes('/');

/** Yahoo writes a share class with a dash, and an exchange rate without its slash. */
export function yahooSymbol(symbol: string): string {
  if (isRate(symbol)) return `${symbol.replace('/', '')}=X`;
  return /\.[A-Z]$/.test(symbol) ? symbol.replace('.', '-') : symbol;
}

/** Gold is a coin in the app. PAXG stands for an ounce of it, and trades all day. */
export const coinSymbol = (symbol: string) => `${symbol === 'XAU' ? 'PAXG' : symbol}-USD`;

export async function priceChart(symbol: string, range: '5d' | '2y', interval: '1d' | '1h'): Promise<Chart> {
  const { chart: { result } } = await ask(`v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}`) as { chart: { result: [Chart] } };
  return result[0];
}

export async function headlinesOn(topic: string): Promise<Headline[]> {
  return (await ask(`v1/finance/search?q=${encodeURIComponent(topic)}&newsCount=10&quotesCount=0`) as { news: Headline[] }).news;
}

async function ask(path: string): Promise<unknown> {
  const response = await fetch(`https://query1.finance.yahoo.com/${path}`, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`Yahoo answered ${response.status}`);
  return response.json();
}
