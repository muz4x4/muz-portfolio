# Portfolio tracker: project brief

A personal, private replacement for the Yahoo Finance app. It tracks US stock holdings and a crypto watchlist, with live prices, everything valued in AUD, and price history charts. Single user, runs on an iPad (Chrome and Safari) and desktop.

Read this file first. Facts marked VERIFIED came from a real test run on 2026-12-19. Everything marked UNVERIFIED is an assumption to test before building on it.

## Design constraints

- Times shown in Brisbane time (AEST, UTC+10, no daylight saving). Australian English and AUD.
- No trading through the app. It is for monitoring only: current prices and holding values.
- Support up to 15 US stocks, plus manual holdings for anything the free feeds do not cover. The user types their tickers into the app; they are never written in this repo.
- Crypto is a watchlist only: Bitcoin and Solana.
- Privacy is a high priority. No accounts, no tracking, no data sent to any server of ours.
- Wants short, direct answers, no flattery, and numbered lists. Challenge weak assumptions.

## Requirements

1. Near-live US stock prices, updating every second or faster (half second is fine) for actively traded stocks.
2. Every holding shown in USD and in AUD. Portfolio total in AUD.
3. Bitcoin and Solana watchlist, priced in AUD.
4. Holdings and transactions recorded in the app (units, date, price, currency, exchange rate on the day).
5. Profit and loss in AUD using the AUD cost base (exchange rate at each purchase date).
6. Charts of price history (5 years, or all available) and of portfolio value over time in AUD.
7. Backup: a button to export all data to a file, a banner reminding the user when a backup is due (over 24 hours old or after changes), and an import button to restore. A file download is the only reliable method on iPad; background or silent backup is not possible in a browser.
8. A "last updated" age on each price, so stale data (dropped connection, sleeping iPad) is obvious.

## Architecture (decided)

- Static web app hosted on GitHub Pages, no back-end. The repo must be public (free GitHub plan). Nothing sensitive may ever be committed.
- All user data stays in the browser (IndexedDB preferred over localStorage). API keys are typed in by the user and stored in the browser only, never in the repo and never in the backup file.
- Plain HTML, CSS and JavaScript, no build step, unless a build step clearly earns its place. Keep it readable.
- The app must work in iPad Safari and Chrome. Chrome on iPad uses the Safari engine, so treat them as the same.
- Reconnect the live stream automatically when the iPad wakes or the tab returns to the foreground.

## Data sources

### Live US stock prices: Finnhub WebSocket (free plan)
- VERIFIED: `wss://ws.finnhub.io?token=KEY`, send `{"type":"subscribe","symbol":"AAPL"}`. Messages: `{"type":"trade","data":[{"s":symbol,"p":price,"t":ms,"v":volume}]}`. Test showed AAPL 18, MSFT 7, NVDA 21 trades in 15 seconds, last trade 1 to 2 seconds old.
- Free plan limit: 50 symbols on the WebSocket, 60 REST calls per minute. Personal, non-commercial use only.
- WebSockets are not subject to CORS, which is why this works from a browser.
- VERIFIED: Finnhub REST `/quote` also works from the browser (CORS allowed). Quote was 25 seconds old. Usable as a fallback or for a first price on load.
- Finnhub free plan does NOT provide historical candles (the endpoint returns 403). Use Twelve Data for history.
- UNVERIFIED: whether free trades include after-hours and the new overnight session. Test during the evening and overnight in Brisbane time.

### Crypto live prices
- VERIFIED: Finnhub stream carries `BINANCE:BTCUSDT` (40 trades in 15 seconds). USDT is a dollar-linked token, close to USD but not exactly.
- VERIFIED: Coinbase `https://api.coinbase.com/v2/prices/BTC-AUD/spot` works from the browser with no key. BTC-AUD 70503 at test time.
- VERIFIED: CoinGecko `https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum&vs_currencies=aud,usd` works with no key. BTC 70487 AUD, within 0.02% of Coinbase. Free Demo plan is about 10,000 calls a month and 100 a minute, so poll sparingly (every few minutes).
- UNVERIFIED: Solana. Try Coinbase `SOL-AUD`, CoinGecko id `solana`, Finnhub `BINANCE:SOLUSDT`.
- UNVERIFIED: crypto history depth on free plans.

### Exchange rates
- VERIFIED: Twelve Data `price?symbol=AUD/USD` works. AUD/USD = 0.64712, CAD/AUD = 1.07176.
- VERIFIED: Frankfurter (daily ECB rates, no key) works from the browser: `https://api.frankfurter.dev/v1/latest?base=USD&symbols=AUD,CAD` and date ranges `/v1/2025-12-01..2025-12-12?base=USD&symbols=AUD`. Daily only, not live. 1 USD = 1.546 AUD at test time, consistent with Twelve Data.
- Refresh the live rate about every 5 minutes. Twelve Data's free plan allows 800 requests a day, so one call a minute would exceed it.

### History: Twelve Data (free plan)
- VERIFIED: `https://api.twelvedata.com/time_series?symbol=AAPL&interval=1day&outputsize=400&apikey=KEY` returned 400 daily rows back to 2025-05-19. CORS works from the browser.
- Limits: 8 requests a minute, 800 a day. 15 stocks is 15 requests, so the first load takes a couple of minutes. Cache history in the browser and only add new days afterwards.
- Error responses arrive as HTTP 200 with `{"status":"error","message":...}`. Check the body, not just the status.
- The `/quote` response `timestamp` field appears to be the start of the daily bar, not the freshness of the price. The close matched Finnhub within 3 cents, so the price looks near-live.
- UNVERIFIED: whether `outputsize=5000` works on the free plan (5 years is about 1,260 rows), how far back "all time" goes per stock, and whether prices are split-adjusted by default.

## Tested results summary (2026-12-19, iPad, Chrome)

All of these returned data from the browser with no proxy: Finnhub WebSocket, Finnhub REST quote, Coinbase, CoinGecko, Frankfurter (latest and history), Twelve Data quote, history and forex. Only the Canadian stock test failed (symbol invalid, see below). No CORS proxy is needed for the current plan. If a provider later blocks browser calls, the fallback is a small free serverless proxy (for example a Cloudflare Worker) that also keeps keys off the page.

## Open questions

1. (Settled) Tickers are entered in the app, never listed here.
2. Stocks listed outside the US. The free feeds may not cover them, so support a manual holding with a hand-entered price and its own currency.
3. Whether the user has full transaction history to enter, or wants daily value snapshots from now on only. Prefer recording transactions, because charts of portfolio value need them.
4. Whether the free Finnhub stream carries after-hours and overnight trades.

## Market hours (Brisbane time)

US exchanges now trade about 23 hours a day on weekdays (overnight session since 6 December 2026). Regular session is 9:30am to 4pm New York time, which is about 12:30am to 7am Brisbane from November to March and about 11:30pm to 6am the rest of the year. Overnight volume is under 1% of the total, so prices then are thin. Show a label for regular, after-hours or overnight, and use the regular-session close for valuations.

## Currency and tax notes

- Each holding has a currency (USD, or CAD for a Canadian listing). Convert to AUD at the live rate for display.
- For cost base and profit, store the exchange rate on each transaction date (auto-filled from history, editable). Australian capital gains tax generally uses AUD at the transaction date. Do not give tax advice in the app; label outputs as informational.

## Build plan

1. Update the test page (`portfolio-api-test.html`, already written) to also test: tickers typed in by the user, `SOL-AUD`, `BINANCE:SOLUSDT`, 5-year history (`outputsize=1300` and `5000`), and an extended-hours check. Report oldest date and row count per stock.
2. Prove the live price panel: one screen, WebSocket, 15 stocks plus BTC and SOL, flash green or red on change, "last updated" age, auto-reconnect.
3. Add holdings and transactions, AUD conversion, cost base, profit and loss.
4. Add history fetch and cache, and the charts.
5. Add backup and restore, with the banner and last-backup tracking.
6. Run alongside Yahoo for a few weeks before relying on it.

## Rules for Claude Code

- Never put API keys, holdings or personal data in the repo, in code, in commit messages or in test fixtures. Use obviously fake sample data.
- Keep the app static and dependency-light. Explain any added library.
- Test in a real browser against the real APIs, and report what was and was not verified. Free plans change, so re-check limits when something fails.
- Keep Australian English and short, clear explanations.

## Files

- `portfolio-api-test.html`: the working browser test page (Finnhub, Coinbase, CoinGecko, Frankfurter, Twelve Data). Keep it as `tests/api-test.html` and extend it first.
