# Muz Portfolio: project brief

A private replacement for the Yahoo Finance app: no ads, no tracking, only the parts that matter. It shows live stock prices, gains and losses, and total net worth, valued in Australian dollars.

Muz owns the project and is its first user. The app is public, so design every feature for any user: nothing about one person's accounts, assets, broker or holdings belongs in the code, the help or this brief.

**Stage: Live** (Muz, 29 December 2026), because the app holds real data. Section 8, Releases, says what may be merged without asking. The repo is public.

Read this file first, then `docs/glossary.md` for the words the code uses. Updated 29 December 2026.

- **VERIFIED**: seen working in a real browser on 19 December 2026.
- **DOCUMENTED**: stated in the provider's own documentation, checked 27 December 2026, but not run.
- **UNVERIFIED**: an assumption. Test it before building on it.

## 1. Scope

1. Each user runs their own private copy of the data on their own device. One stock portfolio each. Monitoring only: the app never trades.
2. Sized for about 15 stocks held, plus a watchlist of about 5.
3. Left out by decision: tax and capital gains, share parcels, debts, news, and more than one portfolio. Dividends and fees never count in a stock's gain; they show only on Money in and out. The help says so, because some users will expect them.
4. Users type or import their own names, tickers, units and values. They never appear in this repo, and the app starts empty.

### What comes when
Agreed with Muz on 27 December 2026. Sections below describe the whole app, so check this list before assuming something exists.

1. **Version 1:** setup guide, demo, Home (total, holdings, watchlist, live prices), stock chart, trades entered by hand, cash, backup to a file, and working offline.
2. **0.3.0:** Money in and out, and loading IG and Yahoo files (Muz, 29 December 2026).
3. **0.4.0:** portfolio graphs, the cash check, ticker lookup and an easier setup (Muz, 29 December 2026).
4. **0.4.1:** loading IG's daily statement PDFs (Muz, 29 December 2026).
5. **0.5.0:** the full-screen analysis chart (Muz, 29 December 2026).
6. **0.6.0:** Google Drive backup with sync between devices (Muz, 29 December 2026; section 7).
7. **0.9.0:** statements loaded by themselves from a Google Sheet (Muz, 29 December 2026; section 4).
8. **0.10.0:** safer trade edits (Muz, 29 December 2026; section 2).
9. **0.11.0:** IG screenshots loaded several at a time (Muz, 29 December 2026; section 4).
10. **0.12.0:** steps for loading statements from email, in setup and Settings (Muz, 29 December 2026).
11. **0.13.0:** a small US beside a full-size $, graph labels on the graph, and lists on Home that fold away (Muz, 29 December 2026).
12. **0.14.1:** the full help, with pictures, and a Help button on Home (Muz, 29 December 2026).
13. **0.15.0:** a summary an assistant can read (Muz, 29 December 2026; section 5).
14. **Next:** assets and net worth.
15. **Later:** help with raising cash, and pairs trading.

## 2. Screens

### Home
This is the main screen, because stocks change the most. Muz agreed the designs on 27 December 2026.

1. **Total** at the top: the whole portfolio, with its change in $ and %. Green for up, red for down. The range buttons change it and every row together. The last choice is remembered on the device; 1D is the first-time default.
2. **Holdings,** largest value first. Each row: ticker with the company name under it, value with the price and its age under it, and change in % and $ (Muz, 29 December 2026). Holdings and the watchlist start open, fold away under their headings, and stay as the user left them on that device (`foldedLists`; Muz, 29 December 2026). Holdings, Cash, No longer held and the watchlist each have a card behind them, so their headings stand out (Muz, 29 December 2026).
3. **Cash,** then the **watchlist** in the user's own order. Watched items never count towards a total.
4. **No longer held,** folded away under Cash: each stock sold completely, with its final profit in A$ (`listSold`). It opens the same screen as a holding, with what it cost and sold for in place of what is held. Its live price is asked for only while it is open (Muz, 29 December 2026).
5. **Top line:** the version, which changes colour when a new one is ready; a small backup light; the demo button; an eye that hides dollar amounts; Help; and a large settings gear. On a narrow phone the version is cut short before anything is pushed off (Muz, 29 December 2026).
6. When a backup is overdue, the small light becomes a large red bar, and a pop-up must be answered once a day.
7. **Profit so far,** once anything has been sold: on sales, on what is still held, and the total, whatever the range (Muz, 29 December 2026). It is folded away under an arrow on the portfolio card, and the device remembers if it was left open. The total is the profit graph's latest figure, and the split uses average cost.
8. No bar of tabs (Muz, 29 December 2026). Everything opens from Home, and every other screen has a Back button, and the gear in the same place as on Home (`HeaderEnd`; a phone held sideways is the exception, because Home has two columns there), in a header that stays in view. Cash is the Cash button, with a small dollar sign, on the portfolio card, and the Cash row (Muz, 29 December 2026). Adding a trade is in Settings only, because most trades come from the broker's files.
9. A wide screen shows Home and the open screen side by side. Only one set of range buttons ever shows: when a stock's chart is beside Home, the buttons under the chart change both.

### Ticker display
Opened from any stock, coin or rate (Muz, 29 December 2026). The ticker code in very large letters, a smaller live price with a much smaller currency sign, and the chart, full screen, with a Minimise button (sizes: Muz, 29 December 2026). It never shows what the user holds.

The price shows its cents. From the first digit that changed, the digits are green after a rise or red after a fall, until the next change (`changedDigits`). The change since the start of the period stays on the line under it (Muz, 29 December 2026).

Its own buttons choose 1H, 4H, 1D or 1W, apart from the range that the rest of the app shares (`tickerPeriod`; Muz, 29 December 2026). They fade after a few seconds and a tap brings them back. The choice is kept for each ticker, on the device. "Show or hide" beside them has the same switches as every other chart, and shares their choices (Muz, 29 December 2026). Where another chart's dashed line is the user's average price, this one shows the price at the start of the period (`hidesHolding`). 1H and 4H use prices a minute apart from Twelve Data, then what the app sees live. UNVERIFIED with real Twelve Data prices.

1. It asks the device to keep its screen on (`stayAwake`), and says so if the device refuses. DOCUMENTED: Home Screen apps can do this from iOS and iPadOS 18.4. UNVERIFIED on a real iPhone or iPad.
2. While it is open the app doesn't switch version or go to Google to renew the sign-in, and the backup pop-up waits. Price alerts still show.
3. The picture moves a few pixels each minute, so a screen left on for hours isn't marked.

### Trades of one stock
Opened from the stock. Newest first, each with its own profit in $ and %, below a summary of the holding. A new trade is always shown for checking before it is added.

A trade from a broker's file opens to read. "Correct this trade" in the small print is the only way to change or delete it (Muz, 29 December 2026).

### Changes
In Settings (Muz, 29 December 2026). After a change, `ChangeNotice` shows a bar at the bottom with Undo for 8 seconds, on any screen. It can be swiped away, and the first three say where this list is. Home has no Undo or Redo buttons.

1. **Recent changes:** the same steps that Undo takes back, in words, with their times. Going back to one takes back every change after it, and all of them can be brought back. Kept only while the app is open.
2. **Broker's trades the user changed:** the broker's figures beside the user's, and "Put back", which is itself a change that Undo can take back. A corrected trade holds the broker's figures in `original`. A deleted one is in `removedTrades`. Both are saved, backed up and synced (`brokerTrades.ts`), since saved format 4. Trades changed before 0.10.0 have neither.

### Several trades at once
Under a stock's trades, "Select several to delete" shows once two or more were typed. Trades from a broker's file can't be selected, for the reason above.

### Demo
Fifteen invented companies with moving prices, for trying the app or showing someone. It uses no network and never touches real data. An orange bar and purple cards make it obvious, and buttons in the bar reset it or go back. Its whole portfolio stays under $50,000, in Help and on the Muz Apps page too, because large sums could put people off (Muz, 29 December 2026). A test checks it.

### How values roll up
1. Stock positions add up to the **portfolio**.
2. Portfolio + cash + other assets = **total assets**.
3. **Net worth** equals total assets, because the app does not track debts. A user with a loan can enter an asset's value after the loan.

Tapping a total or a row opens its chart and breakdown.

### Cash
Always shown to the cent (`formatCash`). `cashNow` gives the one figure that every total uses. Rules set by Muz on 29 December 2026:

1. **With a broker's cash file,** cash is worked out from the records: the files, plus any trade or payment added since. Past balances list only that history, never what was typed. A figure below zero is shown, with a warning, because something is missing.
2. **"Use my own figure"** is off by default. On, the typed figure is used as an override and the gap from the files is shown to the cent. Only the latest one is kept. It never enters the history. It is a cash entry whose id starts `override:`, so the saved format didn't change and older versions still open the data.
3. **Without a file,** the user types the balance, and those balances are listed. A trade changes it only if "Update cash too" is left ticked.
4. The colour of the figure (or of the gap, with an override) is the file's age: green under 7 days, yellow 7 to 30, red over 30.

### IG check
Opened from Cash. It shows each holding the way IG does, to prove the data is right: average price, book cost, value and profit in the stock's own currency, with A$ totals at today's rate. The real A$ profit stays the main figure everywhere else, and this screen explains the difference (Muz, 29 December 2026). VERIFIED 29 December 2026 on one account: average prices and book costs match IG's to a few cents.

### Money in and out
Opened from Cash. It answers one question: does everything add up?

1. Money in, less money out, plus profit and dividends, set against cash plus stocks. Any gap is shown as "unexplained", never hidden or spread around. When cash is worked out from the same records the sum can't fail, so the page says that and claims no check.
2. Every deposit and every payment out is listed with its total, grouped by financial year.
3. Entries come from a broker's files, or are typed.

### Watchlist
A list on Home of about 5 items, such as Bitcoin, gold, the USD/AUD rate, or a stock not held. A coin is a separate item in each currency, US$ or A$ (Muz, 29 December 2026; `createCoin`). A$ keeps the plain id, `crypto:BTC`, because coins had it first. A US stock can be watched in A$ too, as `stock:DEMO1/AUD` (`createStockInHome`; Muz, 29 December 2026). It has no feed: its price and history are the stock's own, converted, and trades never belong to it. The user edits it in the app, and puts it in order by dragging a handle. Every list the user can order works this way, never with up and down arrows.

### Assets and net worth
1. The user adds each asset in the app and gives it any name. Assets can be renamed at any time, and a rename keeps the past values. The app ships with none, and no asset type is built in.
2. Each has a value and a date. A new value adds a point to that asset's chart; it never overwrites the old one.
3. The net worth chart covers everything entered, with a breakdown by part.

### Charts
1. Ranges at every level: 1D, 5D, 1M, 6M, YTD, 1Y, 5Y, ALL.
2. **Portfolio** (Graph on Home): value, profit or cash, zoomed by pinching and moved by dragging. Green upright lines are money in, red ones money out, with amounts, added up by month or year when zoomed out.
   - The value's headline is what the stocks made or lost, not the change in value, because a deposit would look like a gain.
   - Profit is stocks only, sales included, so money in or out never changes it.
   - With a broker's file, cash comes only from the records, and an override shows only as the last point. Without one it starts at the first typed balance, and the screen says so.
   - A stock with no price that day counts at cost, and is named.
   - 1D and 5D cost one download for each stock, so they load one at a time and keep for 30 minutes.
3. **Stock:** hours without prices take no room, so the line always fills the width (Muz, 29 December 2026). Previous close line, left off when it would squash the prices, high, low, volume, after-hours, and a "My holdings" box.
4. The space under the line is shaded. Vertical lines mark the times, with strong contrast above and below the line. The high and low are marked with an arrow and their value, placed to fit any screen shape. Pressing and holding shows an upright and a level line, with a large dot where they cross.
5. Home and every chart share one range, remembered on the device (1D the first time). 1D includes the hours outside the main session. Free history leaves those hours out, so the app fills them with prices it saw while open.
6. The dashed line is the previous close (1D), the user's average price, or for something not held, the price at the start of the range. Its name and price sit on the graph beside it, such as "Avg price US$33.55", with no words under the graph (`placeLabel`, which keeps clear of the other labels; Muz, 29 December 2026). When it is too far from the prices to draw, or zoomed out of view, its name and price sit at that edge with an arrow, because leaving it out looked like a fault (Muz, 29 December 2026). Switches for volume, highs and lows, the dashed line, time lines and cash lines are shared by all charts and remembered on the device. Reset restores them and the zoom.
   On a phone or tablet held upright, the chart takes whatever height is left, so the buttons under it end at the bottom of the screen. Lines that can be empty keep their place, so nothing jumps between stocks (Muz, 29 December 2026).
7. Keep the charts above simple. Everything more goes in the full-screen **Analysis** chart, opened from a stock:
   - Four modes, one at a time: Price, My holding, Compare (up to three others, from 0%) and Ratio.
   - It draws daily prices in the stock's own currency, and Compare and Ratio put the others in that currency too. My holding is in A$. Averages, Bollinger Bands and RSI are worked out in the app from the full history of closes.
   - Its choices and price alerts are in backups and sync (Muz, 29 December 2026). Alerts work only while the app is open, because there is no server.
   - Information only, never advice.

### First-run setup
A step-by-step guide opens on first use, for every user. One step per screen, in plain words, with a tick when each is done.

1. **Add to Home Screen.** Comes first, because data entered in Safari may not carry over to the Home Screen app (UNVERIFIED). Skipped if the app already runs from there.
2. **New here, or restoring?** Restoring asks for the backup and its passphrase, then only for what a backup leaves out: the price keys.
3. **Finnhub key** for live US stock prices. Links to the sign-up page, then tests the pasted key. UNVERIFIED: which personal details sign-up asks for.
4. **Twelve Data key** for price history and the live exchange rate. Tested the same way.
5. **Backup passphrase.** Four suggested words, or the user's own, always visible, with a tick that must be given that it is saved, and a clear warning that it cannot be recovered.
6. **Choose where backups go:** a file on the device or iCloud Drive, which needs no account, or Google Drive.
7. **Positions and cash:** by hand or from a file.
8. **Assets and watchlist.**
9. **First backup.**
10. **Load statements from email automatically** (Muz, 29 December 2026). Optional, and last because it needs Google Drive. The same steps are on the Statement inbox. They are the user's own Gmail filter, connectors and Claude, started by the words in `claudePrompt.ts`, which rely on `scripts/read-statement.ts` keeping its output. It needs a paid Claude plan and IG Australia. UNVERIFIED with those words on another person's account.

Rules:
- Start with an overview of every step: what it is for and how long it takes. It can be opened again from any step.
- The main button of a long screen stays in view (`MainAction`), and a long list folds away, so nobody has to guess that there is more below (Muz, 29 December 2026).
- A step never moves on by itself after a success. It says so and waits for Next.
- Show the chosen passphrase in plain view, then have it typed or pasted once more in `PassphraseField`: a password box with a hidden username of "Muz Portfolio", so the device's password manager files it under the app's name and Face ID can fill it in (Muz, 29 December 2026, as in Spend Analyser). Saving it with Face ID worked on Muz's own device; filling it in on a second one is UNVERIFIED.
- Every step can be skipped. After leaving part way, Home has a Finish setup button until the last step is reached (`setupLeftAt`). Someone who finished once never sees it again. The passphrase step is passed over after a restore, which already sets it. Closing the app loses nothing.
- Say what works without each step. Without a Finnhub key, for example, only crypto is live.
- Explain what each company will learn before sending the user to it.
- The same screens are used in Settings, so there is one version of each form.

### Look and devices
1. Dark theme.
2. iPhone portrait first. iPhone landscape and iPad in both directions must also work.
3. Runs as a Home Screen web app. No in-app lock: the device's own Face ID or passcode is enough.
4. Prices show in the stock's own currency (US$, C$ or $), on Home, its page, its charts and its alerts. Values, gains, costs and totals are in Australian dollars, shown everywhere in the app as plain $, and only other currencies are marked (`currencySymbol`; Muz, 29 December 2026). The US of US$ is small and its $ is as large as the figure (`Amounts`; Muz, 29 December 2026), except on the Analysis chart's price scale, which can't mix sizes. This brief writes A$ to be clear. So a stock's chart can show a different % from its row on Home, which includes the exchange rate (Muz, 29 December 2026).
5. Times in the device's own time zone. Dates and times are stored in one standard form and shown in the device's own style. Australian English, and numbers in the Australian style, because the forms read typed amounts that way.
6. Undo is in the bar that follows a change, and in Settings, Changes (section 2). The steps last until the app closes, and a restore clears them.
7. Keep the home currency (AUD) in one setting in the code, not scattered through it, so another could be offered later. AUD is the only choice for now.

## 3. Calculation rules

1. A position is units, average cost in AUD, and average cost in its own currency.
2. Total gain = market value in AUD now, less units × average AUD cost. It therefore includes currency movement.
3. A buy adds units and re-averages the cost. A sell reduces units and leaves the average cost alone. Reject a sell larger than the position.
4. Day gain = units × (price − previous close), at the current exchange rate. *Proposed default: Yahoo may calculate this differently, so compare the two.*
5. Market value uses the latest regular-session price. Pre-market and after-hours moves are shown separately.
6. Return measures stocks only and must not count a purchase as a gain or a sale as a loss:
   - Gain over a range = value now − value at the start − purchases + sales. Its percentage is that gain ÷ (value at the start + purchases).
   - 1D uses the previous close, at the current exchange rate. ALL compares the units still held with what they cost.
   - Stocks sold completely during the range still count. Cash never does, although the total includes it.
   - A sale takes the same share from each earlier buy, so the profits of the buys add up to the profit still held.
   - A position entered as "Already hold" counts from its entered date, and the screen says "since" that date.
7. Log every change in units, cash and asset values with its date. The value charts are rebuilt from that log and daily prices, so days when the app was not opened are still filled in.
8. **Limit:** portfolio history starts from the first import. Earlier values are not known from current positions alone. Never draw a guess as if it were history.

## 4. Getting positions in

There are three ways in: by hand, from a file, and from screenshots of trades. All of them show a preview, then apply everything or nothing. **One agreed exception** (Muz, 29 December 2026): the statement inbox can load a clean statement without one, only if the user turns that on.

### By hand
A short form adds or corrects a position or a trade. This is the way that works for every user and every broker.

### From a file
"Load files" is on Settings, Money in and out, and in the setup guide. The user chooses all the files at once, taps Process, checks the tickers and the changes, then saves. Undo takes back the whole load.

**Which files.** Each is recognised by its columns, never its name.
1. **IG, the main source:** `TransactionHistory` (the cash record) and `TradeHistory` (every trade, with its A$ total). `ActivityHistory` is optional and only gives ticker codes.
2. **Yahoo:** `portfolio.csv`. It has no A$ totals, so the app uses that day's exchange rate, and its cash is often incomplete, so cash lines start unticked. Chosen with IG files, it only helps find tickers.
3. **IG's daily statement PDFs,** chosen or pasted, several at once. The CSV files win over them. A statement with a line the app doesn't know, or sums that don't add up, is refused whole. It reads buys, sales, dividends, payments and deposits. Other lines, such as fees, have not been seen on one. The app asks before it loads a statement from an account it hasn't seen, because one person can have several. It remembers a yes as a fingerprint (`accounts` in the choices), never the name.

**Loading again** (rules agreed with Muz, 29 December 2026)
1. What is already here is skipped, and only new entries are added.
2. The file has the final word. It replaces a trade that was typed or read from a screenshot, and the preview says how many.
3. Match by reference. Without one, match by date, stock, units and price.
4. When unsure, ask. Never guess.
5. A trade already loaded from a file but missing from a newer one is kept.
6. Names with no ticker are looked up with the search provider. The user confirms every match.
7. The app keeps the last day a cash file covers, taken from the dates in its name, else the day it was saved. Never earlier than its newest line.

**Traps in IG's files** (VERIFIED 29 December 2026 on one full history)
1. Prices are in US cents. Trade times are UTC.
2. A trade's fees can appear as cash rows of their own, carrying the trade's order reference, but `TradeHistory`'s total already includes them. Counting both is wrong.
3. Files give company names, not tickers, and one stock can have several names over time. The user confirms each name once, and the app remembers it.
4. The activity file's codes can be old or differ from the ticker in use, so they are only suggestions.
5. Yahoo can date a trade a day away from IG.
6. Statement times are Sydney's, not UTC, and its prices are rounded to 2 decimals.
7. A statement shows only the last 9 characters of a trade's order reference, so `001~10001` and `1001~1001` are both whole codes. It puts one more digit in front of a cash reference, and which digit says nothing. Charges can be blank.
8. A sale's amount on a statement is already net of its charge, as in `TradeHistory`.
9. A statement is printed early in the morning, so it covers cash only to the day before.

Another broker is one more reader in `src/imports`, giving the same records.

### From the statement inbox
An assistant puts each statement in a Google Sheet, one a row, and the app loads them from there. `scripts/read-statement.ts` turns a PDF into a row (`inboxRow.ts`).

1. "Load clean statements by themselves" is off until the user turns it on, in Settings, Google Drive, Statement inbox. The choice goes to their other devices.
2. **Clean** means the row passes every check, the account is one the user has accepted, every stock is known, and its closing cash is what the records then come to, to the cent (`judgeStatement.ts`). Anything else loads nothing and waits for the user.
3. Oldest first. The first unclear one stops those after it, because their cash builds on it (`planInbox.ts`).
4. It looks after a sync, at most every 10 minutes (`statementLoader.ts`). **Always sync before reading the sheet,** and skip what another device has already loaded: a whole statement by its checksum, and each trade by IG's reference. One load is one Undo, offered in a message. Statements undone, left out or loaded are remembered by checksum, and never load by themselves again.
5. The sheet isn't encrypted and others may write to it, so treat each row as untrusted text. A row that fails a check is named on the screen and never used.
6. Tested with a pretend Google Drive, two devices included. UNVERIFIED with real statements through real Drive.

### From a photo of a broker's trade slip
Chosen in Load files with any other files, several at once (Muz, 29 December 2026). `pictureText.ts` reads them on the device with Tesseract, `CheckSlips` shows each one beside what was read, and only approved details are kept. The picture is only ever held in memory.

1. **It counts as typed** until the broker's record comes. A statement or file then replaces it without asking, matched by reference, or by date, stock, units and price, because one character of a reference can be misread. A screenshot never changes a trade that is already here. One like a saved trade in all but its reference is a question (`mergeSlips.ts`).
2. Cash moves with it when it is worked out from the records. A typed balance moves only if the user ticks it.
3. A statement in the inbox may still load by itself when it only confirms these trades.
4. The reader is about 7 MB, so it is fetched the first time it is used, then kept for offline use. It is part of the app, never from another site.
5. Screenshots read well. Photos of a screen mostly fail, so the app doesn't suggest them. Three real screenshots read right in Node. UNVERIFIED on a real iPhone or iPad.

Each broker's slip is one documented format (`SlipFormat`), so others can be added without changing the app. Every format must give: security name, buy or sell, units, price and its currency, total cost in AUD, trade date and time, and a reference. The user confirms the ticker the first time, because slips lack it.

**First supported format: IG-style slips**
1. The price is in US cents, so divide by 100. Check that units × price ÷ 100 matches Consideration (US$).
2. A SELL shows a negative quantity.
3. Total Value is in AUD. Use it for the AUD cost, not a market exchange rate.
4. The slip is in US$ even when the price feed quotes the stock in C$. Never mix the two.
5. The trade date and time are UTC, the same to the second as in `TradeHistory`.
6. A decimal point can be lost in reading. Units × price against the Consideration shows where it belongs.

Slips and import files hold personal data and never go in this repo.

## 5. Privacy

No company should need to know more about a user than a phone number and email address.

1. Prefer data sources that need no account. Next best is an account needing only an email. Do not add a source that wants more without Muz's yes.
2. No analytics, trackers, ads, or scripts, fonts or images from other sites. Enforce it with a Content Security Policy that lists only the data hosts in use.
3. Price requests carry ticker symbols only. A search sends what the user types, or one company name from a file, and nothing else. Never send units, values, costs, names or any identity.
4. All data stays on the device, except the encrypted backup. **Two agreed exceptions** (Muz, 29 December 2026), both off until the user turns them on. The first is the statement inbox, a Google Sheet that isn't encrypted, made only if the user asks for it, with a warning on its screen. Only the user can turn on loading from it (section 4). VERIFIED 29 December 2026: an assistant's Google connection can add rows to it, and the app reads them.
   The second is the summary for an assistant: `Portfolio summary.txt` in the app's Drive folder, with what is held, cash and profit in plain words (`summaryText.ts`). It never holds trades, notes, broker references, keys or the passphrase, and a test checks that. `sharedSummary.ts` writes it after a sync, when the data has changed or an hour has passed, and bins it when turned off. The choice goes to the user's other devices, but restoring a backup never turns it on. UNVERIFIED: an assistant reading it in real Drive.
5. API keys are typed into Settings on each device. They are never in the repo, the logs, an import file or a backup.

What this cannot hide:
- A provider sees the device's internet address and which tickers are requested. Where an API key is needed, it can link those tickers to the account's email.
- Google or Apple sees that a backup kept with them exists, its name, size and time, but not its contents.
- An AI assistant sees any slip or screenshot given to it. Crop out names and account numbers first.

## 6. Data sources

Aim: real time, as cheap as possible. Bitcoin and bitcoin ETFs matter most (faster than once a second if the feed allows); about once a second is fine for the rest. Do not sign up for a paid plan without Muz's yes.

### Provider interface
Muz may change sources later, Kraken included. No screen or calculation may know which provider is in use.

1. Each provider is one module behind a shared interface: what it covers, subscribe, unsubscribe, latest quote, history, and connection status.
2. Every provider returns the same quote shape: symbol, price, currency, time, session, previous close where known, and whether it is live or delayed.
3. One config file maps each kind of data to a main provider and a fallback. Swapping one means adding a module and changing that file.
4. The same tests run against every provider, using made-up responses.

### Starting plan

| Data | First choice | Fallback | Account |
| --- | --- | --- | --- |
| Bitcoin, Solana live | Kraken WebSocket | Coinbase | None |
| Gold live and past prices | Coinbase | None | None |
| US stocks live | Finnhub WebSocket | Finnhub REST quote | Email and key |
| Price history | Twelve Data | None yet | Email and key |
| Exchange rates | Twelve Data (about every 5 minutes) | Frankfurter (daily) | Email and key; none for Frankfurter |
| Anything not covered | Price typed by hand, with its date | | None |

### Kraken
- DOCUMENTED: `wss://ws.kraken.com/v2`, channel `ticker`. Send `{"method":"subscribe","params":{"channel":"ticker","symbol":["BTC/AUD"]}}`. By default it updates on every trade; `event_trigger: "bbo"` updates whenever the best bid or offer moves.
- VERIFIED 27 December 2026 (by its REST service): BTC, ETH, SOL, XRP, ADA, DOGE and LINK are all offered in AUD, and on 29 December 2026 in USD too, as they are by Coinbase's spot price.
- VERIFIED the same day: **AUD pairs trade rarely.** BTC/AUD averaged a trade every 85 seconds and SOL/AUD every 4 minutes. The best bid and offer on BTC/AUD moved every few seconds, 0.08% apart (SOL/AUD: 0.13%, and slower). So the app uses the middle of the bid and offer, with `event_trigger: "bbo"`, and the last trade only when they are far apart.
- UNVERIFIED: the live feed from the browser.

### Coinbase
- VERIFIED: `https://api.coinbase.com/v2/prices/BTC-AUD/spot` works from the browser with no key.
- DOCUMENTED: the live feed `wss://ws-feed.exchange.coinbase.com` needs no login.
- VERIFIED 27 December 2026: that feed has no BTC or SOL in AUD (only USDC-AUD), so the app uses the spot price above, which has both.
- **Gold** (Muz, 29 December 2026): the same spot address has `XAU-USD` and `XAU-AUD`, an ounce, with no key. With `?date=` it gives the price as that day began in UTC, back to 2018 at least, but today's date gives the price now. So gold shows no change for 1D. VERIFIED: it stood still from 29 January to 27 March 2026 while gold moved, so repeated days are left out. VERIFIED 29 December 2026: a year of weekdays, 260 requests at 8 at once, took about 3 seconds with none refused. The app loads 2 years once, about 15 seconds, then only new days. Five years took too long to finish before someone closes the app. Nobody free has gold minute by minute, so its 1D line is what the app sees while open. Gold is stored as a coin with the symbol `XAU` (`isGold`), so older versions still open the data.
- Spare: CoinGecko (`https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=aud`) is VERIFIED with no key, but suits a check every few minutes, not live prices.

### Finnhub (US stocks)
- VERIFIED: `wss://ws.finnhub.io?token=KEY`, send `{"type":"subscribe","symbol":"AAPL"}`. Messages look like `{"type":"trade","data":[{"s":symbol,"p":price,"t":ms,"v":volume}]}`. In 15 seconds AAPL had 18 trades, MSFT 7 and NVDA 21, the last 1 to 2 seconds old.
- VERIFIED: REST `/quote` works from the browser. The price was 25 seconds old.
- Free plan, as noted on 19 December: 50 symbols on the WebSocket, 60 REST calls a minute, personal use only, and no price history (403).
- The REST fallback cannot match the live stream: 12 stocks at 60 calls a minute is one update every 12 seconds each.
- UNVERIFIED: pre-market, after-hours and overnight trades; whether an iPhone and an iPad can both stream on one key; newer listings; and Canadian listings, which may be delayed or missing.

### Twelve Data (history and exchange rates)
- VERIFIED: `https://api.twelvedata.com/time_series?symbol=AAPL&interval=1day&outputsize=400&apikey=KEY` returned 400 daily rows. `price?symbol=AUD/USD` also works.
- DOCUMENTED: the free plan allows 8 credits a minute and 800 a day. It **excludes pre-market and after-hours data** (that starts at US$99 a month) and does not list Canada.
- Errors arrive as HTTP 200 with `{"status":"error","message":...}`, so check the body.
- The `/quote` `timestamp` looks like the start of the daily bar, not the age of the price.
- 12 stocks take about 2 minutes to load the first time. Cache history on the device and fetch only what is new.
- UNVERIFIED: `outputsize=5000`, how far back ALL goes, split adjustment, and intraday bars for the 1D and 5D charts.

- Reported by Muz: Google refuses to create a new Twelve Data account from inside the Home Screen app, so setup says to use Chrome or Safari.
- Daily prices keep the volume and the day's open, high and low. Closes saved before 0.4.0 are downloaded once more to add them.
- **Limit:** past value multiplies units by closes that may be restated after a share split, so it can be wrong before one. UNVERIFIED how Twelve Data restates them.

### Frankfurter (daily exchange rates)
- VERIFIED: `https://api.frankfurter.dev/v1/latest?base=USD&symbols=AUD,CAD`, and date ranges such as `/v1/2025-12-01..2025-12-12?base=USD&symbols=AUD`. No key.

### Stale prices
1. Show the age of every price. Mark delayed, hand-typed and stale prices clearly.
2. Reconnect on waking, on returning to the app and after a dropped connection, waiting longer between repeated tries.
3. A missing price is shown as missing, never as zero. Totals say when they include a stale price or leave one out.

### Market hours
US exchanges trade about 23 hours on weekdays (overnight session since 6 December 2026). The regular session is 9:30am to 4pm in New York: about 12:30am to 7am in Brisbane from November to March, and 11:30pm to 6am otherwise. Work this out from the New York time zone, not fixed hours. Overnight trading is thin.

## 7. Backup, restore and updates

### Every backup
1. The user picks where backups go: **a file on the device** (including iCloud Drive) or **Google Drive**. One button then does the job.
2. Everything is encrypted on the device first, with the browser's built-in Web Crypto and a passphrase the user chooses. Both places get the same file, and either can be restored.
3. A forgotten passphrase cannot be recovered. Say so when it is set.
4. Backups also hold the chart options and price alerts, each with the time it changed. Changing an alert makes a backup due. Changing a chart option doesn't, and goes with the next one.
5. A file backup also holds the daily prices, compressed and sealed apart from the rest (`history` in the same file), so an older version still opens it and damaged prices never stop a restore. Prices seen during the day are left out.
6. Leaving or closing the app never leaves half a backup. `unfinishedBackup` remembers one that began. A Drive backup starts again by itself, saying so. For a file, one Finish backup button leads back to "Did it save?". The light changes only when a backup is complete.
7. File names hold the local date and time, for example `portfolio-2026-01-31-0915.backup`.

### Backup to a file, including iCloud Drive
1. The button opens the iPhone or iPad share sheet. The user taps Save to Files and picks a folder. One in iCloud Drive can also be opened on their other devices. No account with us or Google is needed.
2. Where sharing files is not available, download the file instead.
3. **The app cannot tidy this folder.** A web app cannot see or delete files there, so keeping only 7 is up to the user. The help says so.
4. **The app cannot tell whether the file was really saved.** Ask "Did it save?" and turn the light green only on a yes. If the user cancels, nothing changes.
5. Restore opens the file picker, and the user chooses the file.
6. DOCUMENTED: sharing must start from a tap, and browsers limit which file types can be shared. UNVERIFIED on iPhone: whether encrypting first uses up the tap, and whether the `.backup` ending is accepted. If not, prepare the file first and offer a second tap, or change the ending.

### Backup to Google Drive
1. Keep the newest 7. Delete the oldest only after the new upload is confirmed, and only files this app made. They go to the Drive bin.
   - A job the user starts (back up, connect, restore) goes through `useDriveJob`, with a progress bar and a warning not to leave the app. Back up now shows it in the button's own place, so it can't be missed; the others use a window. Automatic backups and syncs show only on the sync status (Muz, 29 December 2026).
   - The app backs up by itself about 20 seconds after a run of changes. A later automatic backup on the same day replaces the earlier one, so 7 reach back 7 days of changes. One made with the button is never replaced this way.
2. Use Google's `drive.file` permission, which covers only files the app created. Give the app its own OAuth client ID, limited to the Pages address.
3. Sign in by redirect, without loading Google's script (see Privacy). VERIFIED on a real iPhone and iPad (Muz, 29 December 2026).
4. Google sign-in in a browser app is short-lived, so expect to be asked again.

### Google sign-in for other users
Everyone who uses the app at Muz's address signs in through one Google project that Muz owns. Each user's backups go to their own Drive, and Muz cannot see them.

- DOCUMENTED: `drive.file` is a non-sensitive permission, so it avoids Google's review for sensitive access and its 100-user limit on unapproved apps.
- DOCUMENTED: while the project is in **Testing**, only 100 named people can sign in, they see a warning, and access lapses after 7 days. **The project stays in Testing** (Muz, 29 December 2026), because there is no support email. So people ask Muz to add their Google account first, and the Help says so. Opening it to everyone means switching to **In production**.
- DOCUMENTED: until Google verifies the app's branding, the sign-in screen shows only the web address, not the app's name or logo. Verification needs a home page and a privacy policy on a domain the owner has verified. They are `public/about.html` and `public/privacy.html`. Correct the policy in the same release as any change to what leaves the device.
- DOCUMENTED: **the sign-in screen shows a support email address to every user.** It must be the owner's Google account or a Google Group they manage.
- UNVERIFIED: whether Google accepts a `github.io` address for branding, and whether unverified branding shows users a warning with this permission.
- Whatever happens with Google, backup to a file must work without it.

### Traffic light on the backup button
- **Green:** nothing has changed since the last backup.
- **Yellow:** something has changed.
- **Red:** a change has gone 3 days without a backup.

A change means a position, cash, asset, watchlist or setting. Price movements do not count.

### Restore
1. From Google Drive, list the backups by date and let the user pick one. From a file, open the file picker.
2. Decrypt and check it fully before touching current data. Then replace everything or nothing.
3. Older backup formats must always open.
4. Warn when the last change here is newer than the last change in the backup, and show both times.

### Two devices
**Without Google Drive,** each device holds its own copy and nothing syncs by itself. Moving data means backing up on one and restoring on the other. Warn before restoring over changes that are not backed up.

**With Google Drive** (0.6.0), devices sync through it. Muz agreed the rules on 27 December 2026 and asked for it to work like Cadence (`muz4x4/Cadence`), improved where something is more reliable, secure or faster.

Rules:
1. Fetch anything newer when the app opens, on returning to it, and just before a change is made, if online. Send each change about a second after it is saved.
2. Merge record by record, never file by file. The latest change to a record wins, without asking. A deletion is a change too.
3. A trade that reached both devices is one trade. ISIN + reference identifies it, or the reference alone.
4. Never overwrite newer data.
5. Ask the user only when it is unclear, such as the same record changed on both devices since they last matched, or a merge that would sell more than is held. Until answered, keep both versions.
6. Offline, changes are saved on the device as usual and merged on reconnecting.
7. If the saved data can't be read, sync stops until a good copy is loaded.

Kept from Cadence: a change time on every record, one sync at a time with later requests joined into one more run, a tiny version check before any download, sign-in by redirect with `drive.file`, and a sync status on the main screen.

Different from Cadence, and why:

| Cadence | Here | Why |
| --- | --- | --- |
| One shared file that every device writes | One file per device, written only by that device. Each reads the others' files and merges them | Two devices saving at the same moment cannot overwrite each other |
| Plain JSON | Encrypted like every backup, with the same passphrase on each device | Google never sees holdings or values |
| A clash means both changed since this device's last sync, by the clock | A clash means both differ from the copy last merged, which is kept on the device | Does not depend on two clocks agreeing |
| Checks every 2 seconds | Checks at the moments in rule 1, and about every 30 seconds while open | Saves battery and data |

**Sync status on Home,** beside the version, with the same words as Cadence: Synced (with how long ago), Saving, Syncing, Sign in, Offline, Sync problem. "Passphrase", "1 to check" and "Update needed" are extra. Tapping it syncs, or opens the fix. It does not appear until Drive is connected. The backup light stays, because a sync copies mistakes too and is not a backup.

How it works:
1. `src/domain/merge.ts` holds the rules, and `src/services/driveSync.ts` runs them. Their helpers sit beside them, as `mergeParts.ts`, `mergeTwins.ts` and the other `drive*.ts` files. Every device that merges the same copies, in any order, must end up the same. A test makes random edits on three devices to prove it, so extend that test with every new kind of record.
2. `PortfolioStore` writes the times of trades, movements and the watchlist into `changes`. What those can't show, such as an undone cash balance, goes in the `sync` record saved beside the portfolio. A new field in the portfolio needs a rule in `merge.ts`, or it is lost in a merge.
3. The broker's own record outranks a typed copy of the same trade, and a statement's short copy.
4. Undo can't cross a merge, or it would take back the other device's work.
5. **Restoring while connected** applies the backup as new changes on every device, because merging would bring the newer records straight back.
6. All devices share one passphrase. After it is changed on one, the others ask for the new one before they sync.
7. A device that already has data is asked whether to use Drive's copy or combine both.
8. Daily prices have one shared file in Drive (`Price history`), compressed and encrypted. Any device adds its newer days, about once a day, after everything else. It never shows as a sync problem. Each device still asks Twelve Data for each stock once a day unless another has already shared that day's prices.
9. The sign-in lasts about an hour. The app renews it by going to Google and straight back, only when nothing is half done.
10. When another device has a newer version whose data this one can't read, `OldVersion` says so on Home and the Google Drive screen, with a button to update (Muz, 29 December 2026). This device still sends its own changes and makes backups. When Google wants a new sign-in, every screen that uses Drive shows it with `DriveProblem`.
11. After each sign-in the app checks that it is still the same Google account, and sends nothing if it isn't. If its own file or the folder has been deleted or binned, it makes a new one before it says Synced.
12. VERIFIED on a real iPhone and iPad with real Google Drive, version 0.6.8 (Muz, 29 December 2026): a restore from Drive on one and setup on the other, matching totals, cash changed on each reaching the other, and an interrupted backup starting again. So `drive.file` does list files made on another device. UNVERIFIED: the quiet renewal of the sign-in.

### Version and update
1. Show the version number. Keep it in one place.
2. New versions download by themselves. The app then switches by itself, with no tap: when it is opened, comes back from the background, or hasn't been touched for 10 seconds, but never while anything is saving, syncing, backing up, typed, or could still be undone (Muz, 29 December 2026; `isResting`). The version on Home changes colour when one is ready. Tapping it asks there, Update or Later, and says if a sync is running or something could still be undone (`UpdatePrompt`; Muz, 29 December 2026). It suggests a backup first unless the light is green. A stalled download is dropped and tried again (`public/worker-fetch.js`), because one that hangs would hold up every later version.
3. An update never loses data. Test it with data saved by the previous version.

## 8. Architecture and code

React is Muz's choice (27 December 2026).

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
   | `src/features` | One folder per screen: home, help, stock, ticker, analysis, portfolio, watchlist, money, load, drive, settings | `services`, `domain`, `ui` |
   | `src/ui` | Shared buttons, rows and charts | Nothing else |

   A lint rule enforces the last column. Tests sit beside the code they test.
2. One price service feeds the whole app. Screens never talk to a provider (see section 6).
3. Prices arrive faster than a screen needs. Group updates and redraw only the rows that changed, never the whole list on every trade.
4. Store daily closing prices per ticker, and daily exchange rates. Portfolio and net worth charts are worked out from these and the change log (section 3), so they load at once.
5. **The app must work offline** (Muz, 27 December 2026). A service worker opens it, and everything except new prices, new history and stock search keeps working: the last prices and exchange rate, marked with their age; stored charts; trades, cash and file backups; and the demo. The screenshot reader is the one part fetched later (section 4). Home says when the device is offline. The service worker must never hold the app on an old version. `scripts/check-offline.ts` fails the build if any file is left out. Forcing a newer `minimatch` on the service worker's library did that silently (29 December 2026), so the alerts about it and `glob`, which only the build uses, wait for that library's own update.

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
Muz wants quick versions to try, so match the testing to the risk. Rules about money, data and prices are written test first.

| Change | What runs |
| --- | --- |
| Every change | Type checks, lint, unit tests and build. Aim for under a minute. |
| Looks only (layout, colour, wording) | The above, plus one quick look at iPhone size |
| Money maths, imports, saved data, backup or providers | The above, plus new tests for that change. **Never skipped.** |
| Milestone | The full set |

`src/features/app.test.tsx` opens every screen in the demo, so add each new screen to its list. `npm run e2e` runs the built app in real browsers. GitHub runs it on every pull request in Chromium and in WebKit, Safari's engine. `main` requires the `test` check, which passes only when the `code` and `browser` jobs both have. `@playwright/test` is held at an exact version to match the browsers in Claude's build environment, which has only Chromium.

`scripts/pick-tests.ts` decides from the files changed whether a pull request gets the **fast** or the **full** browser tests. Anything that isn't plainly small gets the full ones, and a small one gets them after its release. They add phones and tablets in both directions, desktop size, US dates in another time zone, a slow phone and connection, thousands of trades, and updating from the version on `main` (`e2e/full`). Run them here with `FULL_TESTS=yes npm run e2e -- --project=chromium-desktop`, and set `BUILT_BEFORE` to a built copy of `main` for the update test.

What no test covers is a real iPhone or iPad, the real price feeds and real Google Drive. Try those before Muz stops using Yahoo, and when Muz asks.

Where the shared release steps for Muz's apps ask for more testing or help updates on each change, this section and the help section below win. Say in each pull request what was not tested. Every browser on an iPhone or iPad here runs on Safari's engine, so a pass in desktop Chrome is not proof.

### Releases
1. Small, frequent versions. Merging to `main` updates the live app, and GitHub deploys only when the checks pass. The app switches by itself (section 7).
2. **A small change goes out by itself:** Claude may squash-merge it once the checks pass (Muz, 27 December 2026). GitHub then runs the full browser tests on it as well, without holding up the release. If they fail, fix it or roll back.
3. **A major change needs Muz's yes each time** (Muz, 29 December 2026). Major means it touches saved data, backup, syncing, updating, security or money, how money is calculated included. So does removing a feature, adding a paid service, account or permission, replacing a main part of the stack, or weakening privacy. If `pick-tests` says `full`, or you are unsure, treat it as major, unless it changes only tests or checks.
4. **Rolling back** means releasing the earlier code again as a new version. It does not undo changes to saved data, so a new data format must keep the old data until the new version is proven. That is why those changes are always major.
5. The version number lives in `package.json` only, and the build copies it into the app. Each release adds a line or two to `CHANGELOG.md`. The update button reads a small version file published with the app.
6. Vite must be set to serve from `/muz-portfolio/`. Renaming the repo would change the address and leave saved data behind.

### Help
**One page, with pictures** (Muz, 29 December 2026), in `src/features/help`. Written for someone who has never met Muz. The order is the benefits, the features, then detailed sections, each with a button in the menu at the top.

1. Say only what this version really does. A change that makes the help wrong updates it in the same release.
2. The benefits, features and pictures are also the app's entry on the Muz Apps page (`muz4x4/muz-apps`), so change both together. The terms in `OwnRiskLine` are a copy of that page's `terms.html`.
3. `npm run build && npm run pictures` takes every picture again from the demo, in about 10 seconds. Run it after a change to a screen that the help shows, then build again and look at them.
4. The profit figures have a made-up example that a test checks. Keep the TradingView credit and link.

The help is part of the app and works offline. Every picture and example uses made-up holdings and values. The pictures of IG and Yahoo are cut down to menus and buttons, with nothing from an account in them.

### Public repo
The repo has been public since 27 December 2026, so that others can use the app.

1. **Licence:** none, because Muz may sell the app. All rights are reserved, so do not add an open source licence. Keep the licence notices of bundled libraries, which stay under their own licences.
2. **Every push is visible to anyone at once,** branches included. Follow section 12.
3. **Other users** bring their own price keys, and their data stays on their own devices. A public copy needs its own Google sign-in setup if it is hosted at another address.
4. **Not advice:** state in the app and the README that prices may be wrong or late, and that nothing in it is financial advice.

## 9. Build plan

The first version covers steps 2 to 8, without Google Drive, assets and net worth. Step 1 could not be done from the build environment, which cannot reach the price providers, so the feeds are written from their documentation and tested with made-up replies. **Treat every UNVERIFIED line in section 6 as still open.**

1. **Test the data.** Extend the API test page with typed-in tickers, Kraken, Coinbase's live feed, extended hours, intraday and 5-year history, and two devices on one key. Report the gaps and costs to Muz before going on.
2. **Set up the personal-data checks and audit the history (section 12). Then make the repo public and set up GitHub Pages and Google Drive** with Muz, securely, one step at a time. Keep the Google project in Testing.
3. **Project skeleton:** React, TypeScript, tests, checks and automatic deploy, with an empty dark home screen on both devices and the basic help page.
4. **Live prices:** the provider interface and the holdings screen.
5. **Positions:** entry by hand, import file, calculations, roll-up, cash and watchlist.
6. **Backup, restore and update.** Backup to a file first, because it is simpler, then Google Drive. Finish this before Muz relies on any data.
7. **Charts, assets and net worth.**
8. **First-run setup guide,** joining the forms built above. Muz tries it from an empty app.
9. **Run beside Yahoo** for a few weeks and explain any difference.
10. **Full tests.**
11. **Open to other users.** Muz adds each person who wants Google Drive to the Google project, because it stays in Testing (section 7).

Later:
- Help with pairs trading: selling some of one stock to buy another, with a "sell X, buy Y" what-if. Information only, never advice.

## 10. Open questions

Ask Muz one at a time, when each matters.

1. If the free feeds miss a stock, or its pre-market and after-hours prices: accept the gap, type a price, or pay?
2. Is backup and restore enough to keep the iPhone and iPad in step?

## 11. Working rules

1. Keep personal data out of the repo, and check every pull request for it (section 12).
2. Merge as set out under Releases (section 8). Never rename the repo, make it public, or delete anything without Muz's yes for that step.
3. When Muz has a task to do, first give the full list of steps, then go through them one at a time.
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
3. **The word list lives outside the repo,** in the ignored file `.personal-words` and as the GitHub Actions secret `PERSONAL_WORDS`. It is itself personal data. If the list is missing, the script says so and fails.
4. **The same script runs on every pull request** and blocks a merge. It reports the file and line only, never the words it found, because logs are public. DOCUMENTED: GitHub does not give secrets to pull requests from outside copies, so those get the pattern checks alone and must be read by a person.
5. **GitHub's own tools:** secret scanning and push protection (DOCUMENTED: on by default for public repos), and Dependabot alerts for unsafe libraries. UNVERIFIED: whether they recognise Finnhub or Twelve Data keys, so the script must.
6. **Claude reads the full diff** and the pull request text before each push, and says in the pull request that it did. A word list cannot spot a real portfolio with the names removed.

### Settings
1. Squash merges only, so drafts do not reach `main`. Drafts still show in the pull request, so this does not hide a mistake.
2. `main` is protected: changes need a pull request with green checks.
3. Commits use GitHub no-reply email addresses. GitHub stamps the account's real address on a merge unless "Keep my email addresses private" is on in the account's email settings, so check that before merging.

### Before the repo goes public (done 27 December 2026)
1. Search every commit (including the author and committer email, which a search of the files misses), branch, pull request (including edits) and issue, using the full word list.
2. Give Muz the results and wait for a yes to go public.
3. If anything personal is found, start again from one clean commit in a new repo with the same name. This is cheap only before the app is live, and needs Muz's yes because the old repo is deleted.

### If something gets out
1. Tell Muz straight away.
2. Replace a leaked key first. That fixes it; deleting the commit does not.
3. For personal data, stop pushing, then ask Muz about making the repo private while GitHub Support removes it. That takes the live app offline on the free plan.

## Files

- `src/`: the app. Section 8 says what each folder is for.
- `docs/glossary.md`: the words the code uses.
- `CHANGELOG.md`: what each version changed, for users.
- `scripts/`: the personal-data check, the licence list made by the build, and the help's pictures.
- `.github/workflows/checks.yml`: the checks on every pull request, and the release when `main` changes. `browser.yml` beside it runs the browser tests, fast or full.
- `e2e/`: the tests that use real browsers.
- `tests/api-test.html`: browser test page for Finnhub, Coinbase, CoinGecko, Frankfurter and Twelve Data.
- `.gitignore`: files that must never be committed.
