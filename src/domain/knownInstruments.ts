import { createCoin, createInstrument, GOLD, HOME_CURRENCY } from './instrument';
import type { Instrument } from './types';

/** Coins and gold, each in US$ and in the home currency, and exchange rates. They are offered by name, since stock search doesn't cover them. */
const COINS: [symbol: string, name: string][] = [
  ['BTC', 'Bitcoin'], ['ETH', 'Ethereum'], ['SOL', 'Solana'], ['XRP', 'XRP'], ['ADA', 'Cardano'], ['DOGE', 'Dogecoin'], ['LINK', 'Chainlink'],
  [GOLD, 'Gold'],
];

export const KNOWN_INSTRUMENTS: readonly Instrument[] = [
  ...COINS.flatMap(([symbol, name]) => [createCoin(symbol, name, 'USD'), createCoin(symbol, name, HOME_CURRENCY)]),
  createInstrument('currency', 'AUD/USD', 'AUD/USD', 'USD'),
  createInstrument('currency', 'USD/AUD', 'USD/AUD', 'USD'),
  createInstrument('currency', 'AUD/CAD', 'AUD/CAD', 'CAD'),
];

export function findKnown(text: string): Instrument[] {
  const wanted = text.trim().toLowerCase().replace('/', '');
  if (wanted === '') return [];
  return KNOWN_INSTRUMENTS.filter(({ symbol, name }) => symbol.toLowerCase().replace('/', '').startsWith(wanted) || name.toLowerCase().includes(wanted));
}
