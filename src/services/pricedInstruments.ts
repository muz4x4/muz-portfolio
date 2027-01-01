import { addDays, HOME_CURRENCY, localDate, pairPrice, positionOf, pricedFrom, type DailySeries, type Instrument, type Portfolio, type Quote, type Timestamp } from '../domain';

/** Longer than a long weekend, when 1D still shows the last day stocks traded. */
const DAYS_AFTER_SALE = 5;

/** What the feeds are asked for. Leaves out stocks that are not watched and were fully sold, except lately, unless the user has one open. */
export function stillFollowed(portfolio: Portfolio, openId: string | null, now: Timestamp = Date.now()): Instrument[] {
  const lately = addDays(localDate(now), -DAYS_AFTER_SALE);
  const traded = new Set(portfolio.trades.filter(({ date }) => date >= lately).map(({ instrumentId }) => instrumentId));
  const followed = Object.values(portfolio.instruments).filter(
    ({ id }) => id === openId || traded.has(id) || portfolio.watchlist.includes(id) || positionOf(portfolio, id).units > 0,
  );
  // A stock followed in two currencies is one price to ask for.
  return [...new Map(followed.map(pricedFrom).map((instrument) => [instrument.id, instrument])).values()];
}

export function convertQuote(quote: Quote, rate: number): Quote {
  return {
    ...quote,
    price: quote.price * rate,
    previousClose: quote.previousClose === null ? null : quote.previousClose * rate,
    extended: quote.extended && { ...quote.extended, price: quote.extended.price * rate },
  };
}

export function pairHistory(instrument: Instrument, series: DailySeries | undefined): DailySeries | null {
  return series ? { currency: HOME_CURRENCY, closes: series.closes.map(({ date, close }) => ({ date, close: pairPrice(instrument, close) })) } : null;
}
