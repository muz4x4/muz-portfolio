import type { Instrument } from '../domain';

/** Keeps track of what a live feed is subscribed to, so only changes are sent. */
export function createSubscriptions(symbolOf: (instrument: Instrument) => string) {
  let bySymbol = new Map<string, Instrument>();
  return {
    replace(instruments: readonly Instrument[]): { added: string[]; removed: string[] } {
      const next = new Map(instruments.map((instrument) => [symbolOf(instrument), instrument]));
      const added = [...next.keys()].filter((symbol) => !bySymbol.has(symbol));
      const removed = [...bySymbol.keys()].filter((symbol) => !next.has(symbol));
      bySymbol = next;
      return { added, removed };
    },
    symbols: () => [...bySymbol.keys()],
    idOf: (symbol: unknown) => (typeof symbol === 'string' ? bySymbol.get(symbol)?.id : undefined),
  };
}
