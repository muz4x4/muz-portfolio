import { buildPosition } from './position';
import type { Instrument, IsoDate, Portfolio, Trade } from './types';

/** A stock the user once held and has sold completely. Amounts are in the home currency. */
export interface SoldStock {
  instrument: Instrument;
  /** What everything sold had cost, and what it was sold for. */
  cost: number;
  proceeds: number;
  profit: number;
  /** Null if it cost nothing. */
  profitPercent: number | null;
  /** The day the last of it went. */
  soldOn: IsoDate;
}

/** The stocks no longer held, the latest sale first. A sold stock that was bought again is a holding. */
export function listSold({ trades, instruments }: Pick<Portfolio, 'trades' | 'instruments'>): SoldStock[] {
  const byInstrument = new Map<string, Trade[]>();
  for (const trade of trades) byInstrument.set(trade.instrumentId, [...(byInstrument.get(trade.instrumentId) ?? []), trade]);
  return [...byInstrument].flatMap(([id, own]) => {
    const instrument = instruments[id];
    const sold = instrument && summariseSold(instrument, own);
    return sold ? [sold] : [];
  }).sort((a, b) => b.soldOn.localeCompare(a.soldOn) || a.instrument.symbol.localeCompare(b.instrument.symbol));
}

function summariseSold(instrument: Instrument, trades: readonly Trade[]): SoldStock | null {
  const { units, salesProfit: profit } = buildPosition(trades);
  const sales = trades.filter(({ side }) => side === 'sell');
  if (units > 0 || sales.length === 0) return null;
  const proceeds = sales.reduce((sum, trade) => sum + trade.totalHome, 0);
  const cost = proceeds - profit;
  const soldOn = sales.reduce((latest, { date }) => (date > latest ? date : latest), '');
  return { instrument, cost, proceeds, profit, profitPercent: cost > 0 ? (profit / cost) * 100 : null, soldOn };
}
