import { NEW_ADDRESS } from './addresses.ts';

/** The only addresses the app may contact. The build puts these in the Content Security Policy. */
export const ALLOWED_HOSTS = [
  'wss://ws.kraken.com',
  'https://api.kraken.com',
  'https://api.coinbase.com',
  'wss://ws.finnhub.io',
  'https://finnhub.io',
  'https://api.twelvedata.com',
  'https://api.frankfurter.dev',
  // Google Drive, only once the user connects it.
  'https://www.googleapis.com',
  // The app itself, so a copy at the old address can tell when the new one is open.
  NEW_ADDRESS,
];
