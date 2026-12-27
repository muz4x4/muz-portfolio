import { createInstrument, HOME_CURRENCY } from './instrument';
import type { Instrument } from './types';

/** Coins and exchange rates offered by name, since stock search doesn't cover them. */
const COINS: [symbol: string, name: string][] = [
  ['BTC', 'Bitcoin'], ['ETH', 'Ethereum'], ['SOL', 'Solana'], ['XRP', 'XRP'], ['ADA', 'Cardano'], ['DOGE', 'Dogecoin'], ['LINK', 'Chainlink'],
];

export const KNOWN_INSTRUMENTS: readonly Instrument[] = [
  ...COINS.map(([symbol, name]) => createInstrument('crypto', symbol, name, HOME_CURRENCY)),
  createInstrument('currency', 'AUD/USD', 'AUD/USD', 'USD'),
  createInstrument('currency', 'AUD/CAD', 'AUD/CAD', 'CAD'),
];

export function findKnown(text: string): Instrument[] {
  const wanted = text.trim().toLowerCase();
  if (wanted === '') return [];
  return KNOWN_INSTRUMENTS.filter(({ symbol, name }) => symbol.toLowerCase().startsWith(wanted) || name.toLowerCase().includes(wanted));
}
