# Muz Portfolio

A private tracker for your stocks, cash and other assets, on your phone. No ads, no tracking, no account.

It shows live prices, gains and losses, and what everything is worth in Australian dollars. It never trades.

**[Open the app](https://muz4x4.github.io/muz-portfolio/)**. Tap **Try the demo** to look around with made-up data.

**Prices may be wrong or late, and nothing here is financial advice.**

## Your data
- It stays on your device. There is no server.
- Price companies see your internet address and the tickers you follow, never how many you hold or what you paid.
- Backups are encrypted with your passphrase before they leave the device. Nobody can recover a forgotten one.

Live US prices and charts need two free keys, from Finnhub and Twelve Data. A third, from Financial Modeling Prep, is only for market indicators. The setup guide shows how to get them.

## For programmers
Needs Node 22.18 or newer.

```sh
npm install
npm run dev      # the app, reloading as you type
npm run check    # types, lint, tests and build
npm run privacy  # looks for personal data; runs before every push
```

Start with [CLAUDE.md](CLAUDE.md), the project brief, then the [glossary](docs/glossary.md). Section 8 of the brief shows how the folders fit together.

`npm run privacy` needs a file called `.personal-words` holding words that must never be published, such as your own name, one a line. Git ignores the file. Where only a one-line setting is possible, put them in the environment variable `PERSONAL_WORDS_LINE` instead, with `|` between them. Use only invented data in code, tests and issues.

## Licence
© 2026 Muz. All rights reserved. Provided as is, with no warranty. Charts by [TradingView Lightweight Charts](https://www.tradingview.com/), under the Apache 2.0 licence.
