import { HOME_CURRENCY, pairPrice, pricedFrom, type DailySeries, type Instrument, type Portfolio, type Quote } from '../domain';

/** What the feeds are asked for. Leaves out stocks that are fully sold and not watched, unless the user has one open. */
export function stillFollowed(portfolio: Portfolio, openId: string | null): Instrument[] {
  const units = new Map<string, number>();
  for (const { instrumentId, side, units: count } of portfolio.trades) {
    units.set(instrumentId, (units.get(instrumentId) ?? 0) + (side === 'sell' ? -count : count));
  }
  const followed = Object.values(portfolio.instruments).filter(
    ({ id }) => id === openId || portfolio.watchlist.includes(id) || (units.get(id) ?? 0) > 1e-9,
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
