/** The only addresses the app may contact. The build puts these in the Content Security Policy. */
export const ALLOWED_HOSTS = [
  'wss://ws.kraken.com',
  'https://api.kraken.com',
  'https://api.coinbase.com',
  'wss://ws.finnhub.io',
  'https://finnhub.io',
  'https://api.twelvedata.com',
  'https://api.frankfurter.dev',
  'https://financialmodelingprep.com',
  // Google Drive, only once the user connects it.
  'https://www.googleapis.com',
];
