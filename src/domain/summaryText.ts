import { splitWatchlist } from './portfolio';
import { currentPoint, splitProfit } from './portfolioHistory';
import { summarise, type Holding, type MarketView } from './portfolioSummary';
import type { IsoDate, Portfolio, Timestamp } from './types';
import { gainPercent } from './valuation';

/**
 * The portfolio in plain words, for an assistant the user has chosen. It isn't encrypted, so it holds only
 * what they own, their cash, their profit and what they follow. Never trades, broker references, notes, keys or the passphrase.
 */
export function writeSummary(portfolio: Portfolio, market: MarketView, today: IsoDate, now: Timestamp): string {
  const { holdings, stocksValue, cash, total, gain, missingPrices } = summarise(portfolio, market, '1D', today);
  // Only what stocks made, as it says. Dividends stay out of a file that isn't locked.
  const { sold, held } = splitProfit(portfolio, currentPoint(portfolio, market, now));
  // Indicators are levels, not something to follow the news of.
  const { prices: watched } = splitWatchlist(portfolio);
  const leftOut = missingPrices > 0 ? `, leaving out ${missingPrices} with no price` : '';
  return [
    'Portfolio summary',
    `Written by the Muz Portfolio app at ${timeOf(now)}.`,
    'Amounts are in Australian dollars unless a line says otherwise. Prices can be wrong or late. This is information, not financial advice.',
    '',
    `Total: ${money(total)}${leftOut}`,
    `Stocks: ${money(stocksValue)}${leftOut}`,
    `Cash: ${cash === null ? 'not entered' : money(cash)}`,
    `Change today: ${change(gain.amount, gainPercent(gain))}${gain.missing > 0 ? `, leaving out ${gain.missing} with no earlier price` : ''}`,
    `Profit on stocks sold: ${change(sold)}`,
    `Profit on stocks still held: ${change(held)}`,
    `Total profit: ${change(sold + held)}`,
    'Dividends are not in any profit.',
    '',
    holdings.length === 0 ? 'Holdings: none' : 'Holdings, largest first:',
    ...holdings.map((holding) => describe(holding, market, stocksValue)),
    '',
    watched.length === 0 ? 'Watchlist: none' : 'Watchlist, followed but not necessarily held:',
    ...watched.map((item) => `- ${nameOf(item)}: ${item.kind === 'crypto' ? 'a coin' : 'a stock'} priced in ${item.currency}`),
    '',
  ].join('\n');
}

function describe({ instrument, position, value, gain }: Holding, market: MarketView, stocksValue: number): string {
  const { currency, id } = instrument;
  const quote = market.quoteOf(id);
  const profit = value === null ? null : value - position.costHome;
  const facts = [
    `${figure(position.units, 0, 8)} units`,
    value === null ? 'value unknown' : `value ${money(value)}${stocksValue > 0 ? ` (${figure((value / stocksValue) * 100, 1, 1)}% of stocks)` : ''}`,
    quote ? `price ${currency} ${figure(quote.price, 2, 4)} at ${timeOf(quote.time)}${quote.delivery === 'live' ? '' : ` (${quote.delivery})`}` : 'no price yet',
    ...(position.averageOwn === null ? [] : [`average price paid ${currency} ${figure(position.averageOwn, 2, 4)}`]),
    `cost ${money(position.costHome)}`,
    ...(profit === null ? [] : [`profit ${change(profit, position.costHome > 0 ? (profit / position.costHome) * 100 : null)}`]),
    ...(gain ? [`today ${change(gain.amount, gainPercent(gain))}`] : []),
  ];
  return `- ${nameOf(instrument)}: ${facts.join('; ')}`;
}

const nameOf = ({ symbol, name }: Holding['instrument']) => `${symbol}${name && name !== symbol ? ` (${name})` : ''}`;

const figure = (value: number, least: number, most: number) => value.toLocaleString('en-AU', { minimumFractionDigits: least, maximumFractionDigits: most });

const money = (value: number) => `${value < 0 ? '-' : ''}$${figure(Math.abs(value), 2, 2)}`;

function change(amount: number, percent: number | null = null): string {
  const sign = amount > 0 ? '+' : '';
  return `${sign}${money(amount)}${percent === null ? '' : ` (${sign}${figure(percent, 1, 1)}%)`}`;
}

/** In UTC and saying so, because whoever reads it may be anywhere. */
const timeOf = (time: Timestamp) => `${new Date(time).toISOString().slice(0, 16).replace('T', ' ')} UTC`;
