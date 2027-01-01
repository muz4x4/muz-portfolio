import { dividendsByStock } from './dividends';
import { tradesByInstrument } from './portfolioSummary';
import { buildPosition } from './position';
import { gainFromStart, gainPercent } from './valuation';
import type { Instrument, IsoDate, Portfolio, Trade } from './types';

/** A stock the user once held and has sold completely. Amounts are in the home currency. */
export interface SoldStock {
  instrument: Instrument;
  /** What everything sold had cost, and what it was sold for. */
  cost: number;
  proceeds: number;
  /** On its sales alone. */
  salesProfit: number;
  /** What it paid while it was held, where a broker's file says which stock that was. */
  dividends: number;
  /** Both together. */
  profit: number;
  /** Against the most money that was in it at once, as everywhere. So it can't be worked out from the cost if that money was used again. Null if it cost nothing. */
  profitPercent: number | null;
  /** The day the last of it went. */
  soldOn: IsoDate;
}

/** The stocks no longer held, the latest sale first. A sold stock that was bought again is a holding. */
export function listSold({ instruments, ...portfolio }: Pick<Portfolio, 'trades' | 'splits' | 'instruments' | 'movements' | 'brokerNames'>): SoldStock[] {
  const dividends = dividendsByStock(portfolio);
  return [...tradesByInstrument(portfolio)].flatMap(([id, own]) => {
    const instrument = instruments[id];
    const sold = instrument && summariseSold(instrument, own, dividends.get(id) ?? 0);
    return sold ? [sold] : [];
  }).sort((a, b) => b.soldOn.localeCompare(a.soldOn) || a.instrument.symbol.localeCompare(b.instrument.symbol));
}

function summariseSold(instrument: Instrument, trades: readonly Trade[], dividends: number): SoldStock | null {
  const { units, salesProfit } = buildPosition(trades);
  const sales = trades.filter(({ side }) => side === 'sell');
  if (units > 0 || sales.length === 0) return null;
  const proceeds = sales.reduce((sum, trade) => sum + trade.totalHome, 0);
  const cost = proceeds - salesProfit;
  const profit = salesProfit + dividends;
  const soldOn = sales.reduce((latest, { date }) => (date > latest ? date : latest), '');
  return { instrument, cost, proceeds, salesProfit, dividends, profit, profitPercent: gainPercent({ amount: profit, base: gainFromStart(trades, 0).base }), soldOn };
}
