# Getting positions in

Part of the project brief, [CLAUDE.md](../CLAUDE.md), which says what VERIFIED, DOCUMENTED and UNVERIFIED mean. Section numbers are the brief's.

There are three ways in: by hand, from a file, and from screenshots of trades. All of them show a preview, then apply everything or nothing. **One agreed exception** (owner, 29 December 2026): the statement inbox can load a clean statement without one, only if the user turns that on.

## By hand
A short form adds or corrects a position or a trade. This is the way that works for every user and every broker.

## From a file
"Load files" is on Settings, Money in and out, and in the setup guide. The user chooses all the files at once, taps Process, checks the tickers and the changes, then saves. Undo takes back the whole load.

**Which files.** Each is recognised by its columns, never its name.
1. **IG, the main source:** `TransactionHistory` (the cash record) and `TradeHistory` (every trade, with its A$ total). `ActivityHistory` is optional and only gives ticker codes.
2. **Yahoo:** `portfolio.csv`. It has no A$ totals, so the app uses that day's exchange rate, and its cash is often incomplete, so cash lines start unticked. Chosen with IG files, it only helps find tickers.
3. **IG's daily statement PDFs,** chosen or pasted, several at once. The CSV files win over them. A statement with a line the app doesn't know, or sums that don't add up, is refused whole. It reads buys, sales, dividends, payments and deposits. Other lines, such as fees, have not been seen on one. The app asks before it loads a statement from an account it hasn't seen, because one person can have several. It remembers a yes as a fingerprint (`accounts` in the choices), never the name.

**Loading again** (rules agreed with the owner, 29 December 2026)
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
10. **Share splits.** IG records one as a sale of everything and a new buy (seen by the owner, 29 December 2026; DOCUMENTED in IG's help: the new position opens at the new ratio, and the book cost may be reset). The app asks about such a pair, and counts it as the split once the user adds one (`splitRecord.ts`). UNVERIFIED: the prices, dates, references and activity type on those rows, because no real file with one has been seen. So the match relies on units and money only: all that was held, about the same total, in the split's ratio, within 7 days. A row that isn't marked as a trade would be left out, and the preview would say so.

Another broker is one more reader in `src/imports`, giving the same records.

## From the statement inbox
An assistant puts each statement in a Google Sheet, one a row, and the app loads them from there. `scripts/read-statement.ts` turns a PDF into a row (`inboxRow.ts`).

1. "Load clean statements by themselves" is off until the user turns it on, in Settings, Google Drive, Statement inbox. The choice goes to their other devices.
2. **Clean** means the row passes every check, the account is one the user has accepted, every stock is known, and its closing cash is what the records then come to, to the cent (`judgeStatement.ts`). Anything else loads nothing and waits for the user.
3. Oldest first. The first unclear one stops those after it, because their cash builds on it (`planInbox.ts`).
4. It looks after a sync, at most every 10 minutes (`statementLoader.ts`). **Always sync before reading the sheet,** and skip what another device has already loaded: a whole statement by its checksum, and each trade by IG's reference. One load is one Undo, offered in a message. Statements undone, left out or loaded are remembered by checksum, and never load by themselves again.
5. The sheet isn't encrypted and others may write to it, so treat each row as untrusted text. A row that fails a check is named on the screen and never used.
6. **What changed** (owner, 1 January 2027): the message opens `LoadedStatementsScreen`, with a part to unfold for each statement, newest first: cash, units and average cost before and after, then every line on it. It shows only what the statement added, and marks what a screenshot had already. One with no trades or payments says that nothing changed. `listStockChanges` works units and cost out from the records, so a statement under Done in the inbox shows them too, on any device. "Agrees to the cent" is about cash alone. A statement also lists every holding, but the row doesn't carry them, so the app can't check units against it.
7. Tested with a pretend Google Drive, two devices included. UNVERIFIED with real statements through real Drive.

## From a photo of a broker's trade slip
Chosen in Load files with any other files, several at once (owner, 29 December 2026). `pictureText.ts` reads them on the device with Tesseract, `CheckSlips` shows each one beside what was read, and only approved details are kept. The picture is only ever held in memory.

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
