# Muz Portfolio: project brief

A private replacement for the Yahoo Finance app: no ads, no tracking, only the parts that matter. It shows live stock prices, gains and losses, and total assets, valued in Australian dollars.

Muz owns the project and is its first user. Everywhere else, this brief says "the owner". The app is public, so design every feature for any user: nothing about one person's accounts, assets, broker or holdings belongs in the code, the help or this brief.

**Stage: Live** (owner, 29 December 2026), because the app holds real data. Section 8, Releases, says what may be merged without asking. The repo is public.

Read this file first, then `docs/glossary.md` for the words the code uses, and the file in `docs` for the part you are changing. Updated 1 January 2027.

- **VERIFIED**: seen working in a real browser on 19 December 2026.
- **DOCUMENTED**: stated in the provider's own documentation, checked 27 December 2026, but not run.
- **UNVERIFIED**: an assumption. Test it before building on it.

## 1. Scope

1. Each user runs their own private copy of the data on their own device. One stock portfolio each. Monitoring only: the app never trades.
2. Sized for about 15 stocks held, plus a watchlist of about 5.
3. Left out by decision: tax and capital gains, share parcels, debts, and more than one portfolio. The app fetches no news itself; Insights brings some, only if the user sets it up. Dividends, and fees and interest that belong to no trade, count in the portfolio's profit (owner, 2 January 2027). A dividend also counts in its stock's profit where the broker's line names it.
4. Users type or import their own names, tickers, units and values. They never appear in this repo, and the app starts empty.

### What comes when
Agreed with the owner on 27 December 2026. Sections below describe the whole app, so check this list before assuming something exists.

1. **Version 1:** setup guide, demo, Home (total, holdings, watchlist, live prices), stock chart, trades entered by hand, cash, backup to a file, and working offline.
2. **0.3.0:** Money in and out, and loading IG and Yahoo files (owner, 29 December 2026).
3. **0.4.0:** portfolio graphs, the cash check, ticker lookup and an easier setup (owner, 29 December 2026).
4. **0.4.1:** loading IG's daily statement PDFs (owner, 29 December 2026).
5. **0.5.0:** the full-screen analysis chart (owner, 29 December 2026).
6. **0.6.0:** Google Drive backup with sync between devices (owner, 29 December 2026; section 7).
7. **0.9.0:** statements loaded by themselves from a Google Sheet (owner, 29 December 2026; section 4).
8. **0.10.0:** safer trade edits (owner, 29 December 2026; section 2).
9. **0.11.0:** IG screenshots loaded several at a time (owner, 29 December 2026; section 4).
10. **0.12.0:** steps for loading statements from email, in setup and Settings (owner, 29 December 2026).
11. **0.13.0:** a small US beside a full-size $, graph labels on the graph, and lists on Home that fold away (owner, 29 December 2026).
12. **0.14.1:** the full help, with pictures, and a Help button on Home (owner, 29 December 2026).
13. **0.15.0:** a summary an assistant can read (owner, 29 December 2026; section 5).
14. **0.16.0:** 1D and 5D graphs that open at once from saved prices (owner, 29 December 2026).
15. **0.17.0:** share splits and reverse splits, and in 0.17.2 a broker's sale and new buy for one (owner, 29 December 2026; section 3).
16. **0.18.0:** assets and total assets (owner, 30 December 2026; `docs/screens.md`).
17. **0.19.0:** Insights, a market summary the user's own Claude writes (owner, 30 December 2026; section 5 and `docs/screens.md`).
18. **0.20.0:** New Insights now, and the watchlist in Insights (owner, 30 December 2026; `docs/screens.md`).
19. **0.22.0:** Insights at times each user chooses, using less of their Claude allowance (owner, 30 December 2026; `docs/screens.md`).
20. **0.23.0:** price alerts removed (owner, 30 December 2026).
21. **0.24.0:** extra parts in Insights, such as a newsletter's emails, for a task that writes them (owner, 30 December 2026; `docs/screens.md`).
22. **0.25.0:** Insights on a stock's graph, and Value or Price for shares (owner, 31 December 2026; `docs/screens.md`).
23. **0.26.0:** Indicators, market indexes at the bottom of Home (owner, 31 December 2026; `docs/screens.md`).
24. **0.27.0:** Cash and shares, a slider that plans which shares to sell for cash or buy with it (owner, 31 December 2026; `docs/screens.md`).
25. **0.28.0:** a list of indicators to pick from (owner, 31 December 2026; `docs/screens.md`).
26. **0.29.0:** Trends in Insights, weekly and monthly (owner, 31 December 2026; `docs/screens.md`).
27. **0.30.0:** Risk, a check of the whole portfolio, in Insights (owner, 31 December 2026; `docs/screens.md`).
28. **0.31.0:** a window that asks for a lapsed Google sign-in (owner, 31 December 2026; `docs/backup-and-sync.md`).
29. **0.34.0:** the times chosen for Insights are saved, and either can be emptied (owner, 1 January 2027; `docs/screens.md`).
30. **0.35.0:** opens on 1D, and an order for the shares (owner, 1 January 2027; `docs/screens.md`).
31. **0.36.0:** Cash and shares keeps its amount, which can be typed (owner, 1 January 2027; `docs/screens.md`).
32. **0.37.0:** what each loaded statement changed (owner, 1 January 2027; `docs/loading-files.md`).
33. **0.38.0:** a message when something holds up an update, and the Cash and shares amount on every device (owner, 1 January 2027; `docs/backup-and-sync.md`).
34. **0.39.0:** when the US market opens and closes, and key dates from Insights (owner, 1 January 2027; `docs/screens.md`).
35. **0.40.0:** profit on only what is still held, in Shares and on a stock's own screen, and how much came from the exchange rate (owner, 2 January 2027; `docs/screens.md`).
36. **0.41.0:** dividends and other fees in profit and its graph, and a profit line that opens on a stock's own screen. Also 1D on a day of trading, and labels that misled (owner, 2 January 2027; `docs/screens.md`).
37. **0.42.0:** 5D covers five US sessions, and the portfolio graph's gain is Home's (`docs/screens.md`).
38. **0.43.0:** dividends on a stock's graph and in its list of transactions, with switches for the list (owner, 2 January 2027; `docs/screens.md`).
39. **0.44.0:** Insights every day, weekends and US holidays included (owner, 2 January 2027; `docs/screens.md`).
40. **Later:** pairs trading.

## 2. Screens
**Read [docs/screens.md](docs/screens.md) before changing a screen.** It holds every design decision and why. The ones that apply everywhere:

1. Dark theme, iPhone upright first. iPhone sideways and iPad both ways must also work.
2. Everything opens from Home. Every other screen has a Back button and the gear in the same place, in a header that stays in view.
3. Values, gains and totals are in Australian dollars, shown as plain $. Prices are in the stock's own currency, such as US$.
4. Cash is always shown to the cent. A figure that doesn't add up is shown, never hidden.
5. Every change can be undone from the bar that follows it, or in Settings, Changes.
6. The demo uses invented companies and no network, never touches real data, and stays under $50,000. A test checks the total.
7. Lists are put in order by dragging, never with arrows.
8. Every tap shows at once that it was noticed (owner, 30 December 2026). `theme.css` dims anything pressed. Work that takes longer says what it is doing and how it ended.

## 3. Calculation rules

1. A position is units, average cost in AUD, and average cost in its own currency.
2. Total gain = market value in AUD now, less units × average AUD cost. It therefore includes currency movement.
3. A buy adds units and re-averages the cost. A sell reduces units and leaves the average cost alone. Reject a sell larger than the position.
4. Day gain = units × (price − previous close), at the current exchange rate. *Proposed default: Yahoo may calculate this differently, so compare the two.*
5. Market value uses the latest regular-session price. Pre-market and after-hours moves are shown separately.
6. Return must not count a purchase as a gain or a sale as a loss. Home's card and the profit graph add dividends and other fees of the same days to it (`withIncome`), and a stock's row adds its own dividends:
   - Gain over a range = value now − value at the start − purchases + sales. Its percentage is that gain ÷ the most money in shares at once over the range: value at the start, plus purchases, less sales, at its highest (`mostInvested`; owner, 30 December 2026). Adding up every purchase would count money again each time it is reused after a sale, and make a loss look small.
   - 1D counts what was already held from the previous close, at the current exchange rate, and what was bought or sold since then from its own price (`isSincePreviousClose`; owner, 2 January 2027). ALL counts everything since the first trade, sales included, so it equals Total profit (owner, 30 December 2026). Home calls it "all time". A stock's row counts its own earlier sales too, as every other range does.
   - Stocks sold completely during the range still count. Cash never does, although the total includes it.
   - A sale takes the same share from each earlier buy, so the profits of the buys add up to the profit still held.
   - A position entered as "Already hold" counts from its entered date, and the screen says "since" that date.
7. Log every change in units, cash and asset values with its date. The value charts are rebuilt from that log and daily prices, so days when the app was not opened are still filled in.
8. A share split, or a reverse one, is a record of its own (`splits.ts`) and never edits a trade, so a broker's file still matches when it is loaded again. `portfolio.trades` are as made; `tradesOf` and `positionOf` give them in today's units. Units and prices change, and what was paid doesn't. A trade on the day of the split counts as after it.
   - The app may ask about a split when old trades don't fit the daily prices (`suggestSplit`), but only the user adds one.
   - A broker may record a split as a sale of everything and a new buy. `splitRecord.ts` matches that pair to the split and counts it once, so its sale is not a real one. It is worked out each time and never saved. `suggestFromRecord` asks about a pair with no split. Cash still counts both rows, as the broker does.
9. **Limit:** portfolio history starts from the first import. Earlier values are not known from current positions alone. Never draw a guess as if it were history.

## 4. Getting positions in
**Read [docs/loading-files.md](docs/loading-files.md) before changing anything in `src/imports`.** It lists the files each broker gives and their traps. The main rules:

1. Three ways in: by hand, from a file, and from screenshots of trades. All show a preview, then apply everything or nothing. The one exception is a clean statement in the statement inbox, only if the user turns that on.
2. What is already here is skipped. The broker's file has the final word over anything typed or read from a picture.
3. When unsure, ask. Never guess.
4. Treat each row of the statement inbox as untrusted text.
5. Slips and import files hold personal data and never go in this repo.

## 5. Privacy

No company should need to know more about a user than a phone number and email address.

1. Prefer data sources that need no account. Next best is an account needing only an email. Do not add a source that wants more without the owner's yes.
2. No analytics, trackers, ads, or scripts, fonts or images from other sites. Enforce it with a Content Security Policy that lists only the data hosts in use.
3. Price requests carry ticker symbols only. A search sends what the user types, or one company name from a file, and nothing else. Never send units, values, costs, names or any identity.
4. All data stays on the device, except the encrypted backup. **Three agreed exceptions** (owner, 29 and 30 December 2026), all off until the user turns them on. The first is the statement inbox, a Google Sheet that isn't encrypted, made only if the user asks for it, with a warning on its screen. Only the user can turn on loading from it (section 4). VERIFIED 29 December 2026: an assistant's Google connection can add rows to it, and the app reads them.
   The second is the summary for an assistant: `Portfolio summary.txt` in the app's Drive folder, with what is held, cash, profit and the watchlist in plain words (`summaryText.ts`). It never holds assets, trades, notes, broker references, keys or the passphrase, and a test checks that. `sharedSummary.ts` writes it after a sync, when the data has changed or an hour has passed, and bins it when turned off. The choice goes to the user's other devices, but restoring a backup never turns it on. VERIFIED 30 December 2026: an assistant's Google connection can read it in real Drive.
   The third is the `Insights` sheet, where the user's own assistant leaves a market summary that names their stocks, what they gained or lost, and what they watch, and the trends in what they hold. The app only reads it. Beside it, `Insights wishes.txt` holds what the user typed about what they want. The sheet's words come from news pages, so `openInsightsRow` takes them as plain text, refuses a row with any fault whole, and allows only https links. Nothing in it reaches the user's data.
5. API keys are typed into Settings on each device. They are never in the repo, the logs, an import file or a backup.

What this cannot hide:
- A provider sees the device's internet address and which tickers are requested. Where an API key is needed, it can link those tickers to the account's email.
- Google or Apple sees that a backup kept with them exists, its name, size and time, but not its contents.
- An AI assistant sees any slip or screenshot given to it. Crop out names and account numbers first.

## 6. Data sources
**Read [docs/data-sources.md](docs/data-sources.md) before changing anything in `src/providers`.** It holds what each provider offers, its limits, and what is still UNVERIFIED.

1. Aim: real time, as cheap as possible. Do not sign up for a paid plan without the owner's yes.
2. No screen or calculation may know which provider is in use. Each is one module behind a shared interface, and one config file picks them.
3. In use: Kraken and Coinbase for coins and gold, Kraken for coins within the day, Finnhub for live US stocks, Twelve Data for history and exchange rates, Financial Modeling Prep for market indexes, Frankfurter as a spare for exchange rates.
4. Show the age of every price. A missing price is shown as missing, never as zero.
5. Work out market hours from the New York time zone.

## 7. Backup, restore, sync and updates
**Read [docs/backup-and-sync.md](docs/backup-and-sync.md) before changing anything in `src/backup`, the `drive*.ts` files or `src/domain/merge.ts`.** The rules that must never break:

1. Everything is encrypted on the device before it leaves. A forgotten passphrase can't be recovered, and the app says so.
2. The backup light turns green only when a backup is complete. Half a backup is never kept.
3. Restore checks the whole backup first, then replaces everything or nothing. Older formats must always open.
4. Sync merges record by record, never file by file, and each device writes only its own file. Ask the user only when it is unclear, and keep both versions until answered.
5. Every device that merges the same copies, in any order, must end up the same. Extend the three-device test with every new kind of record.
6. A new field in the portfolio needs a rule in `merge.ts`, or it is lost in a merge.
7. The Google project stays in Testing, so Muz adds each person who wants Google Drive. Correct `public/privacy.html` in the same release as any change to what leaves the device.
8. An update never loses data, and never happens while anything is saving, syncing, typed or could be undone.

## 8. Architecture and code

React is the owner's choice (27 December 2026).

### Stack

| Part | Choice | Why |
| --- | --- | --- |
| Screens | React | The most widely known, so the easiest to hand over |
| Language | TypeScript, strict | Catches mistakes before they reach the phone |
| Build | Vite | Turns the source into plain static files |
| Storage | IndexedDB | On the device, and holds years of history |
| Charts | TradingView Lightweight Charts | Open source and built for price charts |
| Tests | Vitest | Shares its setup with Vite |
| Hosting | GitHub Pages | Static files; no server and no accounts of ours |

### Structure
1. Separate concerns. Each folder has one job:

   | Folder | Job | May use |
   | --- | --- | --- |
   | `src/domain` | Money maths and rules, as plain functions | Nothing else |
   | `src/providers` | One module per price source | `domain` |
   | `src/storage` | Saved data and its upgrades | `domain` |
   | `src/backup` | Encryption, Google Drive, restore | `domain`, `storage` |
   | `src/imports` | Reads brokers' files and plans what loading them would change | `domain` |
   | `src/services` | Joins the parts, such as the price service | All of the above |
   | `src/features` | One folder per screen: home, help, insights, market, stock, assets, ticker, analysis, portfolio, watchlist, indicators, money, load, drive, settings | `services`, `domain`, `ui` |
   | `src/ui` | Shared buttons, rows and charts | Nothing else |

   A lint rule enforces the last column. Tests sit beside the code they test.
2. One price service feeds the whole app. Screens never talk to a provider (see section 6).
3. Prices arrive faster than a screen needs. Group updates and redraw only the rows that changed, never the whole list on every trade.
4. Store daily closing prices per ticker, and daily exchange rates. Portfolio and asset charts are worked out from these and the change log (section 3), so they load at once.
5. **The app must work offline** (owner, 27 December 2026). A service worker opens it, and everything except new prices, new history and stock search keeps working: the last prices and exchange rate, marked with their age; stored charts; trades, cash and file backups; and the demo. The screenshot reader is the one part fetched later (section 4). Home says when the device is offline. The service worker must never hold the app on an old version. `scripts/check-offline.ts` fails the build if any file is left out. Forcing a newer `minimatch` on the service worker's library did that silently (29 December 2026), so the alerts about it and `glob`, which only the build uses, wait for that library's own update.

### Code rules
1. Write it for the next programmer: small modules, clear names, and comments that explain why. Use one word for one idea everywhere (for example always `quote`, never also `tick` or `priceUpdate`), and list those words in `docs/glossary.md`.
2. Every library is bundled into the app at build time. Nothing loads from another site when the app runs.
3. Add a library only if it clearly earns its place, and explain why. Commit the lock file, and install from it exactly.
4. Lightweight Charts requires its NOTICE text and a link to TradingView on a page users can open. DOCUMENTED: the logo on the chart may be turned off once that is done elsewhere, so both go on the in-app help page. The link opens only if tapped, and must not pass on the app's address.
5. Money: keep full precision in calculations and round only for display. Test rounding, zero units, missing prices and currency conversion.
6. Keep it light: load charts and backup code only when first used, and stop price feeds when the app is hidden.

### Saved data
1. If data cannot be read, stop and say so. Never replace it with empty or sample data. `RecoveryScreen` then offers the copy in Drive or a backup. The damaged data stays in place until a good copy that isn't empty is saved, and is then kept as `unreadable-` and its revision. The device joins Drive again as a new one, so its own last copy there is merged in too. Data from a newer version isn't damaged, so nothing may replace it. A screen that breaks shows `CrashScreen`, and a setting that can't be saved shows a warning (`isSettingUnsaved`).
2. Ask the browser for persistent storage. Number the data format, and test each upgrade with data from the previous version.
3. All Muz's apps share the address `muz4x4.github.io`, so they can read each other's browser storage. Use a unique database name, and never clear storage broadly.

### Testing: fast by default
The owner wants quick versions to try, so match the testing to the risk. Rules about money, data and prices are written test first.

| Change | What runs |
| --- | --- |
| Every change | Type checks, lint, unit tests and build. Aim for under a minute. |
| Looks only (layout, colour, wording) | The above, plus one quick look at iPhone size |
| Money maths, imports, saved data, backup or providers | The above, plus new tests for that change. **Never skipped.** |
| Milestone | The full set |

`src/features/app.test.tsx` opens every screen in the demo, so add each new screen to its list. `npm run e2e` runs the built app in real browsers. GitHub runs it on every pull request in Chromium and in WebKit, Safari's engine. `main` requires the `test` check, which passes only when the `code` and `browser` jobs both have. `@playwright/test` is held at an exact version to match the browsers in Claude's build environment, which has only Chromium.

`scripts/pick-tests.ts` decides from the files changed whether a pull request gets the **fast** or the **full** browser tests. Anything that isn't plainly small gets the full ones, and a small one gets them after its release. They add phones and tablets in both directions, desktop size, US dates in another time zone, a slow phone and connection, thousands of trades, and updating from the version on `main` (`e2e/full`). Run them here with `FULL_TESTS=yes npm run e2e -- --project=chromium-desktop`, and set `BUILT_BEFORE` to a built copy of `main` for the update test.

What no test covers is a real iPhone or iPad, the real price feeds and real Google Drive. Try those before the owner stops using Yahoo, and when the owner asks.

Where the shared release steps for Muz's apps ask for more testing or help updates on each change, this section and the help section below win. Say in each pull request what was not tested. Every browser on an iPhone or iPad here runs on Safari's engine, so a pass in desktop Chrome is not proof.

### Releases
1. Small, frequent versions. Merging to `main` updates the live app, and GitHub deploys only when the checks pass. The deploy refuses a commit older than the live one, so re-running an old release can't put it back. The app switches by itself (section 7).
2. **A small change goes out by itself:** Claude may squash-merge it once the checks pass (owner, 27 December 2026). GitHub then runs the full browser tests on it as well, without holding up the release. If they fail, fix it or roll back.
3. **A major change needs the owner's yes each time** (owner, 29 December 2026). Major means it touches saved data, backup, syncing, updating, security or money, how money is calculated included. So does removing a feature, adding a paid service, account or permission, replacing a main part of the stack, or weakening privacy. If `pick-tests` says `full`, or you are unsure, treat it as major, unless it changes only tests or checks.
4. **Rolling back** means releasing the earlier code again as a new version. It does not undo changes to saved data, so a new data format must keep the old data until the new version is proven. That is why those changes are always major.
5. The version number lives in `package.json` only, and the build copies it into the app. Each release adds a line or two to `CHANGELOG.md`. The update button reads a small version file published with the app.
6. Vite must be set to serve from `/muz-portfolio/`. Renaming the repo would change the address and leave saved data behind.

### Help
**One page, with pictures** (owner, 29 December 2026), in `src/features/help`. Written for someone who has never met the owner. The order is the benefits, the features, then detailed sections, each with a button in the menu at the top.

1. Say only what this version really does. A change that makes the help wrong updates it in the same release.
2. The benefits, features and pictures are also the app's entry on the Muz Apps page (`muz4x4/muz-apps`), so change both together. The terms in `OwnRiskLine` are a copy of that page's `terms.html`.
3. `npm run build && npm run pictures` takes every picture again from the demo, in about 10 seconds. Run it after a change to a screen that the help shows, then build again and look at them.
4. The profit figures have a made-up example that a test checks. Keep the TradingView credit and link.

The help is part of the app and works offline. Every picture and example uses made-up holdings and values. The pictures of IG and Yahoo are cut down to menus and buttons, with nothing from an account in them.

### Public repo
The repo has been public since 27 December 2026, so that others can use the app.

1. **Licence:** none, because the owner may sell the app. All rights are reserved, so do not add an open source licence. Keep the licence notices of bundled libraries, which stay under their own licences.
2. **Every push is visible to anyone at once,** branches included. Follow section 12.
3. **Other users** bring their own price keys, and their data stays on their own devices. A public copy needs its own Google sign-in setup if it is hosted at another address.
4. **Not advice:** state in the app and the README that prices may be wrong or late, and that nothing in it is financial advice.

## 9. What is left to build
The first version is done, and section 1 says what came after it. Left:

1. **Run beside Yahoo** for a few weeks and explain any difference.
2. **Later:** help with pairs trading: selling some of one stock to buy another, with a "sell X, buy Y" what-if. Information only, never advice.

The feeds were written from the providers' documentation and tested with made-up replies, so treat every UNVERIFIED line in `docs/data-sources.md` as still open.

## 10. Open questions

Ask the owner one at a time, when each matters.

1. If the free feeds miss a stock, or its pre-market and after-hours prices: accept the gap, type a price, or pay?
2. Is backup and restore enough to keep the iPhone and iPad in step?

## 11. Working rules

1. Keep personal data out of the repo, and check every pull request for it (section 12).
2. Merge as set out under Releases (section 8). Never rename the repo, make it public, or delete anything without the owner's yes for that step.
3. When the owner has a task to do, first give the full list of steps, then go through them one at a time.
4. Short, direct answers with numbered points. No flattery. Challenge weak assumptions, and say plainly what is untested.
5. Free plans change. Check the limits again when something fails.

## 12. Keeping personal data out of the repo

**A standing rule for every change, by anyone, including Claude.** Once something reaches a public repo, treat it as copied. Deleting it later does not take it back: DOCUMENTED, old commits stay reachable through pull requests until GitHub Support removes them.

### Never in the repo
1. Real names, email addresses, account or fund names, account numbers and trade references.
2. Which stocks a user holds, and any real units, costs, values or dates of trades.
3. Slips, screenshots of a real portfolio, Yahoo exports, import files and backups, even encrypted ones.
4. API keys, passphrases and Google client secrets. (The app's public Google client ID is not a secret.)

This covers code, tests, comments, commit messages, branch names, pull requests, issues, build logs and pictures.

### Made-up data only
1. Tests, examples and help pictures use invented companies and round numbers, such as ticker `DEMO1`, 100 units at $10. Never start from a real file and change it.
2. A bug seen with real data is reproduced with made-up data. The real case stays in the private chat.

### Checks, in the order they catch things
1. **`.gitignore`** blocks the usual file names. It is a net, not a guarantee.
2. **A script run before every push** (`npm run privacy`, which `npm install` sets up as a Git hook) looks for key patterns, email addresses and a private word list (names, account and fund names, account numbers). This is the check that matters most, because once a push reaches a public repo, it is too late.
3. **The word list lives outside the repo,** in the ignored file `.personal-words` and as the GitHub Actions secret `PERSONAL_WORDS`. A Claude environment, which only takes one line, holds it as `PERSONAL_WORDS_LINE` with `|` between the items. It is itself personal data. If the list is missing, the script says so and fails.
4. **The same script runs on every pull request** and blocks a merge. It reports the file and line only, never the words it found, because logs are public. DOCUMENTED: GitHub does not give secrets to pull requests from outside copies, so those get the pattern checks alone and must be read by a person.
5. **GitHub's own tools:** secret scanning and push protection (DOCUMENTED: on by default for public repos), and Dependabot alerts for unsafe libraries. UNVERIFIED: whether they recognise Finnhub or Twelve Data keys, so the script must.
6. **Claude reads the full diff** and the pull request text before each push, and says in the pull request that it did. A word list cannot spot a real portfolio with the names removed.

### Settings
1. Squash merges only, so drafts do not reach `main`. Drafts still show in the pull request, so this does not hide a mistake.
2. `main` is protected: changes need a pull request with green checks.
3. Commits use GitHub no-reply email addresses. GitHub stamps the account's real address on a merge unless "Keep my email addresses private" is on in the account's email settings, so check that before merging.

### Before the repo goes public (done 27 December 2026)
1. Search every commit (including the author and committer email, which a search of the files misses), branch, pull request (including edits) and issue, using the full word list.
2. Give the owner the results and wait for a yes to go public.
3. If anything personal is found, start again from one clean commit in a new repo with the same name. This is cheap only before the app is live, and needs the owner's yes because the old repo is deleted.

### If something gets out
1. Tell the owner straight away.
2. Replace a leaked key first. That fixes it; deleting the commit does not.
3. For personal data, stop pushing, then ask the owner about making the repo private while GitHub Support removes it. That takes the live app offline on the free plan.

## Files

- `src/`: the app. Section 8 says what each folder is for.
- `docs/`: the glossary, and the details of the screens, loading files, data sources, and backup and sync.
- `CHANGELOG.md`: what each version changed, for users.
- `scripts/`: the personal-data check, the readers an assistant runs (`read-statement.ts`, `get-insights-figures.ts`, `check-insights.ts`, and `trend-steps.ts`, `get-trend-figures.ts` and `check-trends.ts` for Trends), the licence list made by the build, and the help's pictures.
- `.github/workflows/checks.yml`: the checks on every pull request, and the release when `main` changes. `browser.yml` beside it runs the browser tests, fast or full.
- `e2e/`: the tests that use real browsers.
- `tests/api-test.html`: browser test page for Finnhub, Coinbase, CoinGecko, Frankfurter and Twelve Data.
- `.gitignore`: files that must never be committed.
