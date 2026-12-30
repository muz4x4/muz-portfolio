# Data sources

Part of the project brief, [CLAUDE.md](../CLAUDE.md), which says what VERIFIED, DOCUMENTED and UNVERIFIED mean. Section numbers are the brief's.

Aim: real time, as cheap as possible. Bitcoin and bitcoin ETFs matter most (faster than once a second if the feed allows); about once a second is fine for the rest. Do not sign up for a paid plan without the owner's yes.

## Provider interface
The owner may change sources later, Kraken included. No screen or calculation may know which provider is in use.

1. Each provider is one module behind a shared interface: what it covers, subscribe, unsubscribe, latest quote, history, and connection status.
2. Every provider returns the same quote shape: symbol, price, currency, time, session, previous close where known, and whether it is live or delayed.
3. One config file maps each kind of data to a main provider and a fallback. Swapping one means adding a module and changing that file.
4. The same tests run against every provider, using made-up responses.

## Starting plan

| Data | First choice | Fallback | Account |
| --- | --- | --- | --- |
| Bitcoin, Solana live | Kraken WebSocket | Coinbase | None |
| Gold live and past prices | Coinbase | None | None |
| US stocks live | Finnhub WebSocket | Finnhub REST quote | Email and key |
| Price history | Twelve Data | None yet | Email and key |
| Market indexes | Financial Modeling Prep | None | Email and key |
| Coins within the day | Kraken | Twelve Data | None |
| Exchange rates | Twelve Data (about every 5 minutes) | Frankfurter (daily) | Email and key; none for Frankfurter |
| Anything not covered | Price typed by hand, with its date | | None |

## Kraken
- DOCUMENTED: `wss://ws.kraken.com/v2`, channel `ticker`. Send `{"method":"subscribe","params":{"channel":"ticker","symbol":["BTC/AUD"]}}`. By default it updates on every trade; `event_trigger: "bbo"` updates whenever the best bid or offer moves.
- VERIFIED 27 December 2026 (by its REST service): BTC, ETH, SOL, XRP, ADA, DOGE and LINK are all offered in AUD, and on 29 December 2026 in USD too, as they are by Coinbase's spot price.
- VERIFIED 29 December 2026: `https://api.kraken.com/0/public/OHLC?pair=BTCUSD&interval=5` gives the latest 720 bars with no key, and allows requests from the app's address. A coin's prices within the day come from here (`krakenIntraday.ts`), with Twelve Data as the fallback, so they use up none of its 8 requests a minute. UNVERIFIED: on a real iPhone.
- VERIFIED the same day: **AUD pairs trade rarely.** BTC/AUD averaged a trade every 85 seconds and SOL/AUD every 4 minutes. The best bid and offer on BTC/AUD moved every few seconds, 0.08% apart (SOL/AUD: 0.13%, and slower). So the app uses the middle of the bid and offer, with `event_trigger: "bbo"`, and the last trade only when they are far apart.
- UNVERIFIED: the live feed from the browser.

## Coinbase
- VERIFIED: `https://api.coinbase.com/v2/prices/BTC-AUD/spot` works from the browser with no key.
- DOCUMENTED: the live feed `wss://ws-feed.exchange.coinbase.com` needs no login.
- VERIFIED 27 December 2026: that feed has no BTC or SOL in AUD (only USDC-AUD), so the app uses the spot price above, which has both.
- **Gold** (owner, 29 December 2026): the same spot address has `XAU-USD` and `XAU-AUD`, an ounce, with no key. With `?date=` it gives the price as that day began in UTC, back to 2018 at least, but today's date gives the price now. So gold shows no change for 1D. VERIFIED: it stood still from 29 January to 27 March 2026 while gold moved, so repeated days are left out. VERIFIED 29 December 2026: a year of weekdays, 260 requests at 8 at once, took about 3 seconds with none refused. The app loads 2 years once, about 15 seconds, then only new days. Five years took too long to finish before someone closes the app. Nobody free has gold minute by minute, so its 1D line is what the app sees while open. Gold is stored as a coin with the symbol `XAU` (`isGold`), so older versions still open the data.
- Spare: CoinGecko (`https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=aud`) is VERIFIED with no key, but suits a check every few minutes, not live prices.

## Finnhub (US stocks)
- VERIFIED: `wss://ws.finnhub.io?token=KEY`, send `{"type":"subscribe","symbol":"AAPL"}`. Messages look like `{"type":"trade","data":[{"s":symbol,"p":price,"t":ms,"v":volume}]}`. In 15 seconds AAPL had 18 trades, MSFT 7 and NVDA 21, the last 1 to 2 seconds old.
- VERIFIED: REST `/quote` works from the browser. The price was 25 seconds old.
- Free plan, as noted on 19 December: 50 symbols on the WebSocket, 60 REST calls a minute, personal use only, and no price history (403).
- The REST fallback cannot match the live stream: 12 stocks at 60 calls a minute is one update every 12 seconds each.
- UNVERIFIED: pre-market, after-hours and overnight trades; whether an iPhone and an iPad can both stream on one key; newer listings; and Canadian listings, which may be delayed or missing.

## Twelve Data (history and exchange rates)
- VERIFIED: `https://api.twelvedata.com/time_series?symbol=AAPL&interval=1day&outputsize=400&apikey=KEY` returned 400 daily rows. `price?symbol=AUD/USD` also works.
- DOCUMENTED: the free plan allows 8 credits a minute and 800 a day. It **excludes pre-market and after-hours data** (that starts at US$99 a month) and does not list Canada.
- Errors arrive as HTTP 200 with `{"status":"error","message":...}`, so check the body.
- The `/quote` `timestamp` looks like the start of the daily bar, not the age of the price.
- 12 stocks take about 2 minutes to load the first time. Cache history on the device and fetch only what is new. Prices for 1D and 5D go ahead of daily ones (`fetchAhead`). Everything in the background leaves 2 of the 8 requests free, so the stock on the screen needn’t wait for the next minute (`Turn`, 0.17.1). A waiting request moves forward when its graph is opened. A batch of symbols costs one credit each, so it saves nothing.
- UNVERIFIED: `outputsize=5000`, how far back ALL goes, and intraday bars for the 1D and 5D charts.

- Reported by the owner: Google refuses to create a new Twelve Data account from inside the Home Screen app, so setup says to use Chrome or Safari.
- Daily prices keep the volume and the day's open, high and low. Closes saved before 0.4.0 are downloaded once more to add them.
- DOCUMENTED (29 December 2026): daily prices are restated after a share split, and intraday prices aren't. The app relies on neither. `restateCloses`, `restatePoints` and `restateQuote` compare the prices on each side of a split the user entered, and restate only what still needs it. They run when prices are read, so what is stored stays as the provider gave it. UNVERIFIED with a real split.
- **Limit:** a split too small to tell from a day's normal move, such as 21-for-20, can be judged wrongly.

## Financial Modeling Prep (market indexes)
- DOCUMENTED 31 December 2026: the free plan allows 250 requests a day, holds 5 years of daily closes, is for personal use, and covers `^GSPC`, `^DJI`, `^IXIC` and six more it doesn't name. It has nothing within the day. So each level is asked for at most every 20 minutes.
- VERIFIED the same day: it lets a browser read its replies (`access-control-allow-origin: *`), checked with a wrong key, which gives 401.
- Seen by the owner in the live app with a free key, 31 December 2026: the key is accepted, and `^VIX` and `^IXIC` work. `^NDX`, `^TNX`, `^RUT` and `^DJI` showed no level, although the pricing page names `^DJI`. The app didn't say why then, so whether the plan refused them or a limit was reached is UNVERIFIED.
- UNVERIFIED: how late the level is, which others are among the nine (the user can ask with a button, `planCheck.ts`, one request each), and exactly how it refuses an index outside the plan (the app takes 402, 403 or 404 as that, 429 as a limit, and names an empty reply separately).
- Looked at and left, 31 December 2026: Yahoo and FRED don't let a web page read their replies. Twelve Data, Alpha Vantage and Massive want a paid plan for these indexes. Cboe refused the test machine.

## Frankfurter (daily exchange rates)
- VERIFIED: `https://api.frankfurter.dev/v1/latest?base=USD&symbols=AUD,CAD`, and date ranges such as `/v1/2025-12-01..2025-12-12?base=USD&symbols=AUD`. No key.

## Stale prices
1. Show the age of every price. Mark delayed, hand-typed and stale prices clearly.
2. Reconnect on waking, on returning to the app and after a dropped connection, waiting longer between repeated tries.
3. A missing price is shown as missing, never as zero. Totals say when they include a stale price or leave one out.

## Market hours
US exchanges trade about 23 hours on weekdays (overnight session since 6 December 2026). The regular session is 9:30am to 4pm in New York: about 12:30am to 7am in Brisbane from November to March, and 11:30pm to 6am otherwise. Work this out from the New York time zone, not fixed hours. Overnight trading is thin.
