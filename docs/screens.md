# Screens

Part of the project brief, [CLAUDE.md](../CLAUDE.md), which says what VERIFIED, DOCUMENTED and UNVERIFIED mean. Section numbers are the brief's.

## Home
This is the main screen, because stocks change the most. The owner agreed the designs on 27 December 2026.

1. **Portfolio** at the top: shares and cash, as the broker shows it, with its change in $ and %. Green for up, red for down. The range buttons change it and every row together. The words for the period have a line of their own, so the card stays the same height on every range (owner, 30 December 2026). It starts on 1D at each opening, and on coming back after half an hour (`onReturn`), and is never saved. On any other range the words for the period are a yellow label that says “not today”. Both are because a 5D loss was taken for last night’s (owner, 1 January 2027). On 1D those words are “today” only if stocks traded today. On a weekend or a holiday they name the last day they did, such as “Thu 31 Dec (US)”, or say “last trading day” when coins are held too (`latestDay`). The percentage says “on shares”, because the total above it holds cash (owner, 2 January 2027). **Total assets,** the portfolio plus the assets, always shows to the right of the change once there is an asset (owner, 30 December 2026).
2. **Shares** (the holdings; renamed by the owner, 30 December 2026). A button in the heading changes their order with each tap: largest value first, biggest profit first, then ticker from A to Z (`orderHoldings`, kept on the device; owner, 1 January 2027). Profit is the dollars made over the range chosen, as each row shows, so the button names the range. Each row: ticker with the company name under it, value with the price and its age under it, and change in % and $ (owner, 29 December 2026). A switch in the heading has three choices (`HoldingView`, kept on the device). Value or Price chooses which is on the top line, in large print, and the other goes under it with the price’s age (owner, 31 December 2026). Held shows the value with the profit on only the units still held, against the average price paid, whatever the range, because Value on ALL counts sales too (`withHeldGain`; owner, 2 January 2027). A line under the heading says so. Holdings and the watchlist start open, fold away under their headings, and stay as the user left them on that device (`foldedLists`; owner, 29 December 2026). Shares, Assets, No longer held and the watchlist each have a card behind them, so their headings stand out (owner, 29 December 2026).
3. **Assets** (below), the **watchlist**, and last **Indicators** (owner, 31 December 2026), each in the user's own order. Watched items never count towards a total.
4. **No longer held,** folded away under Assets: each stock sold completely, with its final profit in A$ (`listSold`). Its total says “all time”, because the range never changes it (owner, 2 January 2027). It opens the same screen as a holding, with what it cost and sold for in place of what is held. Its live price is asked for only while it is open (owner, 29 December 2026), and for five days after its last trade, which 1D needs.
5. **Top line:** the version, which changes colour when a new one is ready; a small backup light; Insights, once set up; an eye that hides dollar amounts; Help; and a large settings gear. Where there is little room, on a narrow phone or beside another screen on an iPad, the version is cut short before anything is pushed off (owner, 29 December 2026).
6. When a backup is overdue, the small light becomes a large red bar, and a pop-up must be answered once a day.
7. **Profit so far,** once there is a trade: on sales, on what is still held, dividends, other fees and interest, and the total, whatever the range (owner, 29 December 2026; dividends and fees added 2 January 2027). It shows cents so that it can be added up by hand, and leaves out a line with no entries. “Other” fees, because a trade's own fees are in its total and would count twice. It is folded away under an arrow on the portfolio card, and the device remembers if it was left open. The total is the profit graph's latest figure, and the split uses average cost.
8. No bar of tabs (owner, 29 December 2026). Everything opens from Home, and every other screen has a Back button, and the gear in the same place as on Home (`HeaderEnd`; a phone held sideways is the exception, because Home has two columns there), in a header that stays in view. The Cash button on the portfolio card shows the balance to the cent and opens Cash. There is no Cash row (owner, 30 December 2026). Adding a trade is in Settings only, because most trades come from the broker's files.
9. A wide screen shows Home and the open screen side by side. Only one set of range buttons ever shows: when a stock's chart is beside Home, the buttons under the chart change both.

## Insights
Agreed with the owner on 30 December 2026. A short market summary that the user's own Claude writes on a schedule and leaves in a sheet in their Drive. The app has no key for Claude and never calls it.

1. **The button** took the Demo button's place on Home. The demo is in Settings, and on Home while it is empty. It isn't there until the user has made the sheet (`showsInsights`, which syncs). Green when there is one this device hasn't opened, yellow while one the user asked for is on its way, grey otherwise, with its age when the US market has closed since and nothing newer came (`isBehind`).
2. **The page:** how the shares went, what moved them, the market, and what is coming up. Every line opens for more, and all start closed. Profit and changes are number fields of their own, so that hiding amounts hides them. The words for Claude tell it to keep them out of the text.
3. **Schedule:** each user chooses one or two times in the setup, where they live (owner, 30 December 2026). It suggests one while the US market is open and one after its latest close of the year there, because clocks change on different days (`domain/insightsSchedule.ts`). In Brisbane that is 4:15 and 7:15 am. The times chosen in the setup are saved as a choice, `insights times`, so they are there next time (owner, 1 January 2027). Either box can be emptied, but the words for Claude need at least one. The task in Claude has its own times, which the app can't see or change. So no screen may state the suggested times as the ones in use, or say when the next is due: the owner, who runs one a day, read them as two (1 January 2027). No daily one is written on a day the market is closed.
4. **The sheet** has one row for each summary, at most 8 daily ones, and the newest good one wins. A row that is half written, doesn't add up or comes from the future is passed over, and the last good one stays (`domain/insights.ts`). It is kept on the device, so it opens offline.
5. **The words for Claude** are in `insightsPrompt.ts`. They ask for the Drive and Sheets connectors only, and the setup has the user check that (owner, 30 December 2026). A task was given every connector the user had, email included, and it reads web pages that could try to mislead it. Each run uses the user's Claude allowance, so they keep it small (owner, 30 December 2026): `scripts/get-insights-figures.ts` gets the prices, does the sums and finds new headlines, Claude reads a few pages and writes only the words, and `scripts/check-insights.ts` joins the two and checks them. Tasks set up earlier still give that script the whole layout, so it must accept both. The scripts need nothing installed. Prices and headlines come from Yahoo, which needs no account but doesn't offer this officially. Web searches alone found few pages from the same day (seen 30 December 2026). Only symbols are sent, from the user's Claude and never from the app. The layout in them is tested against the reader. Other people set it up from the gear, Google Drive, Insights. The chat they paste the words into only makes the task: asked to run it there too, Claude opened a web page for each stock and wanted an approval for each (seen 30 December 2026). Once one has come, the setup puts those steps away.
6. **Guide my Insights** (owner, 30 December 2026): a screen with one box, for what to cover, what to skip and how long to make it. A button on the Insights page opens it, and another in the setup. The words are saved as `Insights wishes.txt` in the app's Drive folder, not in the sheet, because writing to a second tab would need another Google service turned on. That file is the only copy, so it needs Drive and is in no backup. Empty means the standard version. The words for Claude let it change only the content.
7. **On a stock's graph** (owner, 31 December 2026), a button above it at the right opens only what the newest summary says about that stock, already open. It isn't there when there is nothing but a figure. The movers name their stock, but stories don't, so `domain/insightsAbout.ts` looks for the ticker or the company's name as whole words. A ticker of one or two letters counts only when written as one, such as $AI, because it could be an ordinary word. It can miss a story that uses another name. In an extra part, a line without a link is about the part itself and is left out.
8. The app looks after a sync, at most every 5 minutes, and when the page opens (`insightsFeed.ts`).
9. **New Insights now** (owner, 30 December 2026) opens the user's own scheduled task in Claude, where they tap Run now. The app can't start the task: Claude's address for that refuses a web page. So it only notes the time and looks after every sync, for 20 minutes (`LONGEST_WAIT`). When one arrives, a message pops up over any other screen. Tapping Insights always opens the last one, and the button stands at the top once that is over an hour old, so reading it again never sends the user to Claude. The link to the task is a choice, `insights task`, and only a claude.ai address is accepted. Without it the button opens the list of tasks.
10. **A run the user asked for** always writes, but a scheduled one writes nothing on a day the US market is closed. The task tells them apart by the time in Brisbane, so its times are in its words too.
11. **Trends** (owner, 31 December 2026) is a second page in Insights, for what builds over weeks and months.
    - **When:** once a weekend, after Friday's close in New York, holidays too. The first in a calendar month is the longer look, over 6 to 12 months (`trendsDue`). One written in the last week of a month counts for the next month too, because a second one days later would cost a lot and say little. `scripts/trend-steps.ts` decides, and prints the steps only when one is due. So other days cost nothing, and better steps need no new words from the user.
    - **Rows:** they share the Insights sheet, with keys that start `trends-`. At most 6, counted apart from the daily ones, so the longer look outlasts four weekly ones. The device keeps them too. Earlier versions of the app pass over them.
    - **Cost:** a script does every sum. A week's look finds reasons only for shares that moved 8% or more that week, at most 5. The longer look covers up to 20. The app shows each share's newest reason, with its date.
    - **Honesty:** every reason says "likely". Each big trend says what would prove it wrong, and each background sign has the case against it. New ideas are trends, never shares to buy. Each names a fund that stands for it, and the script marks it a month or more later against the S&P 500, so Claude doesn't mark itself. Failed ones stay for a year.
    - **Background facts** in `trendSteps.ts`, such as the presidential cycle's averages, were checked on 31 December 2026. Nobody publishes an official global money supply, and bitcoin's supposed 10 to 12 week lag behind it failed in 2025 and 2026.
    - `ShareTrend` shows one share's reason under it on Cash and shares, from what is already in memory, because those rows redraw as the slider moves.
12. **Risk** (owner, 31 December 2026) is the third page in Insights: a check of the whole portfolio, from fixed sums in `domain/portfolioCheck.ts`. It needs no assistant and nothing leaves the device.
    - **How long it lasts** takes the monthly amount from the cash rules (`cashGoals`), or else the average of the last three months. That amount rises 3% a year, cash is spent first and earns nothing, and shares grow 5% a year or not at all, with and without halving first. It shows a range because one figure would look like a forecast.
    - **What falls together** compares weekly moves over a year and joins shares whose moves have an average correlation of at least 0.5. It goes by prices, not by sector, because the app doesn't know sectors.
    - **The biggest fall** is what today's units would have been through in the past year. Shares without a year of prices are left out and named.
    - It is worked out once a minute, not with every price. The owner asked for a time (2 January 2027). The heading gives that of the newest price used, because that of the sum would always be now. Shares whose price is too old to go with it are named (`pricesUsed`).
13. **Biggest moves** puts what is held and watched together, the biggest percent first. Something only watched has no change in dollars and is left out of the sums.
14. **Extra parts** (owner, 30 December 2026): `sections` in the layout, each with a heading and a line for each point, folded away at the end. Two are in use: a newsletter's emails, and posts on X. They show only when a task writes them. The standard words, the setup and the help leave them out: emails need a task that can reach the user's email, and most should not have that. `joinWords` cuts everything after the page's own address from their links, because an email's links can sign in whoever has them, and refuses a post on X over 36 hours old. X has no free way to read what is popular (checked 30 December 2026). A web search limited to x.com finds some recent posts, but not how many people saw them.

## Ticker display
Opened from any stock, coin or rate (owner, 29 December 2026). The ticker code in very large letters, a smaller live price with a much smaller currency sign, and the chart, full screen, with a Minimise button (sizes: The owner, 29 December 2026). It never shows what the user holds.

The price shows its cents. From the first digit that changed, the digits are green after a rise or red after a fall, until the next change (`changedDigits`). The change since the start of the period stays on the line under it (owner, 29 December 2026).

Its own buttons choose 1H, 4H, 1D or 1W, apart from the range that the rest of the app shares (`tickerPeriod`; owner, 29 December 2026). They fade after a few seconds and a tap brings them back. The choice is kept for each ticker, on the device. "Show or hide" beside them has the same switches as every other chart, and shares their choices (owner, 29 December 2026). Where another chart's dashed line is the user's average price, this one shows the price at the start of the period (`hidesHolding`). 1H and 4H use prices a minute apart from Twelve Data, then what the app sees live. UNVERIFIED with real Twelve Data prices.

1. It asks the device to keep its screen on (`stayAwake`), and says so if the device refuses. DOCUMENTED: Home Screen apps can do this from iOS and iPadOS 18.4. UNVERIFIED on a real iPhone or iPad.
2. While it is open the app doesn't switch version or go to Google to renew the sign-in, and the backup pop-up waits.
3. The picture moves a few pixels each minute, so a screen left on for hours isn't marked.

## What is held of one stock
The blue box under a stock's graph, and above its trades: average price, value and units, then Total profit on a line of its own that opens to its parts (owner, 2 January 2027). One sold completely has Final profit in the same place. Total profit always equals the stock's row on Home with ALL chosen.

1. **The parts** are Still held, Sold and Dividends, in the same words as Profit so far. A part with nothing in it is left out, and with only one part there is nothing to open. Open, every figure shows cents so that it can be added up by hand. Whether it is open is kept on the device (`isStockProfitOpen`).
2. **Under Still held,** a stock in another currency shows Price, and Exchange rate and fees, with the same sum as IG check (`brokerCheck`). Fees are named because the average price paid leaves them out while the dollars paid include them. It is left out when a price paid isn't known.
3. **Dividends** are matched by the name in the broker's line, which must be one the user has already matched to a stock (`brokerNames`). Any other, such as one typed by hand, counts only in the total on Home and is never guessed at. IG's line says DIVIDEND or DISTRIBUTION. VERIFIED 2 January 2027 against one real set of IG files: every dividend line used the same name as the trades.
4. Held in Shares is the units still held alone, so it has no dividends.

## Trades of one stock
Opened from the stock. Newest first, each with its own profit in $ and %, below a summary of the holding. A new trade is always shown for checking before it is added.

A trade from a broker's file opens to read. "Correct this trade" in the small print is the only way to change or delete it (owner, 29 December 2026).

## Share splits
"Add a share split" is under a stock's trades (owner, 29 December 2026). It takes the new units, the old units and the first day at the new price, and shows the units and average price before and after. The split then shows among the trades, and tapping it offers Delete. An older trade shows its units as made, with the number since the split.

When old trades don't fit the daily prices, Home asks about it above the holdings and the form is filled in except for the date. "It didn't split" stops the question on that device. If a split that was added is what doesn't fit, Home points to that one instead of offering another. It can't notice one for a position entered as Already hold.

A sale of everything and a new buy that look like a broker's record of a split are asked about too, with the date filled in and what happens to the average price and the profit on sales. Once the split is added, the two rows leave the list of trades and show on the split's own screen, where tapping one opens it.

## Changes
In Settings (owner, 29 December 2026). After a change, `ChangeNotice` shows a bar at the bottom with Undo for 8 seconds, on any screen. It can be swiped away, and the first three say where this list is. Home has no Undo or Redo buttons.

1. **Recent changes:** the same steps that Undo takes back, in words, with their times. Going back to one takes back every change after it, and all of them can be brought back. Kept only while the app is open.
2. **Broker's trades the user changed:** the broker's figures beside the user's, and "Put back", which is itself a change that Undo can take back. A corrected trade holds the broker's figures in `original`. A deleted one is in `removedTrades`. Both are saved, backed up and synced (`brokerTrades.ts`), since saved format 4. Trades changed before 0.10.0 have neither.

## Several trades at once
Under a stock's trades, "Select several to delete" shows once two or more were typed. Trades from a broker's file can't be selected, for the reason above.

## Demo
Fifteen invented companies with moving prices, for trying the app or showing someone. It uses no network and never touches real data. An orange bar and purple cards make it obvious, and buttons in the bar reset it or go back. Its whole portfolio stays under $50,000, in Help and on the Muz Apps page too, because large sums could put people off (owner, 29 December 2026). A test checks it.

## How values roll up
1. Shares + cash = the **portfolio**.
2. Portfolio + assets = **total assets**.
3. There is no net worth figure, because the app does not track debts. A user with a loan can enter an asset's value after the loan.

Tapping a total or a row opens its chart and breakdown.

## Cash
Always shown to the cent (`formatCash`). `cashNow` gives the one figure that every total uses. Rules set by the owner on 29 December 2026:

1. **With a broker's cash file,** cash is worked out from the records: the files, plus any trade or payment added since. Past balances list only that history, never what was typed. A figure below zero is shown, with a warning, because something is missing.
2. **"Use my own figure"** is off by default. On, the typed figure is used as an override and the gap from the files is shown to the cent. Only the latest one is kept. It never enters the history. It is a cash entry whose id starts `override:`, so the saved format didn't change and older versions still open the data.
3. **Without a file,** the user types the balance, and those balances are listed. A trade changes it only if "Update cash too" is left ticked.
4. The colour of the figure (or of the gap, with an override) is the file's age: green under 7 days, yellow 7 to 30, red over 30.

## Cash and shares
Agreed with the owner on 31 December 2026. Opened from Cash. A slider chooses an amount, and the list under it says which shares to sell for it, or to buy with it. A calculator: it places no trades and saves nothing but the cash rules and the amount.

1. **The slider** (`planSlider.ts`): zero in the middle, selling on the left up to everything held, buying on the right up to the cash there is. Small amounts get more of the track. Dragging is only good for a rough amount, so tapping the amount types an exact one, with a Sell or Buy switch, and the arrows move it by $500 (owner, 1 January 2027). A typed plus means sell, because cash goes up, and a minus means buy (owner, 1 January 2027). So the buttons beside the slider are arrows: − and + there would say the opposite.
   - **The amount is kept** between sessions (`plannedAmount.ts`; owner, 1 January 2027), and the shares are worked out again each time. The screen says when it is from last time, since the same amount can suggest other shares on another day, and Back to $0 clears it. Either end is kept as everything there is, not as a figure. It is one of the choices, `planned amount`, so it is in backups and goes to the user's other devices, where the later change wins (owner, 1 January 2027). A typed amount is saved at once, and a drag once the finger rests.
2. **The plan** (`tradePlan.ts`): up to $10,000 takes three trades at most, then about one more for each $5,000. No trade under about $500. Those two are the owner's rules. Few trades come before small ones: within the count it takes no more than a quarter of a holding if it can, then up to three quarters, choosing larger holdings if it must. Only when that isn't enough does it add trades, and with every share in, the limit rises to all of each. Each share says what part of its holding goes, and what that holding is worth now (owner, 31 December 2026). Whole shares only, and never over the amount. What they can't make up is shown.
3. **Which shares:** each one's even part is in proportion to its value. RSI and Bollinger Bands (`priceSignal.ts`) and the long trend move it between half and double. The trend counts for as much as the other two together.
4. **Only shares already held.** Coins and anything without a price are left out by name.
5. **Settling** (`settling.ts`; owner, 31 December 2026): a share isn't sold for two trading days after a big drop, or bought for two after a big rise. Big is twice its usual daily move, and at least 3%. Moves while the market is closed count too. If the amount can't be met without those shares, it falls short and says so.
6. **Sell big, Sell, Hold, Buy or Buy big** (`cashAdvice.ts`), from the user's own cash rules: the part to keep in cash, what goes out each month, and how many months of that to keep. They are one choice, `cash goals`, in backups and sync, and nothing shows until they are typed. Running short comes first. Then cash may run a quarter over its part when shares are overbought, and a quarter under when oversold. Big needs cash and prices to point the same way.
7. **Tags,** such as "Bargain? 38% below your last sale", compare the price with the user's own trades. They are information only and never choose a share (owner, 31 December 2026).
8. **Speed:** everything slow is worked out once a minute (`usePlanning`), so a move of the slider runs only `planTrades`. The prices hold still for that minute too, so the list can be copied into a broker's app.
9. **Tested on past prices,** 96 well-known US shares, 2013 to 2026, in made-up portfolios of 15. Shares picked to sell did about 1.3% worse over the next three months than the whole portfolio, and shares picked to buy about 0.7% better. That came from the long trend. Overbought and oversold alone didn't help. The effect halved, and could be chance, on the 63 shares listed since 2012. The list has no company that failed, and the rule was chosen on the same prices, so both figures flatter it. The call at the top did about as well as keeping cash steady, with under half the trades. Overbought shares didn't warn of a fall. Waiting for a share to settle made no clear difference. So the screen never promises a gain.

## IG check
Opened from Cash. It shows each holding the way IG does, to prove the data is right: average price, book cost, value and profit in the stock's own currency, with A$ totals at today's rate. The real A$ profit stays the main figure everywhere else, and this screen explains the difference (owner, 29 December 2026). VERIFIED 29 December 2026 on one account: average prices and book costs match IG's to a few cents.

## Money in and out
Opened from Cash. It answers one question: does everything add up?

1. Money in, less money out, plus profit and dividends, set against cash plus stocks. Any gap is shown as "unexplained", never hidden or spread around. When cash is worked out from the same records the sum can't fail, so the page says that and claims no check.
2. Every deposit and every payment out is listed with its total, grouped by financial year.
3. Entries come from a broker's files, or are typed.

## Indicators
Market indexes such as ^VIX and ^GSPC, in the last section on Home, added and ordered on a screen of their own (`IndicatorsScreen`). They are levels, not money, so they have no currency sign, no value and no trades, and the summary for an assistant leaves them out. They are saved in the watchlist as stocks whose symbol starts with `^` (`createIndicator`), so backups and sync hold them with no new field, and an older version still opens the data, showing them under Watching with no price. `splitWatchlist` parts the two lists. The free source has only daily levels, so 1D says there is no graph, and 5D is drawn from closes. The name is the main label, with the symbol small beneath (owner, 31 December 2026). The list offers the nine in the free plan, each with what it tells you, and a symbol typed by hand covers a paid plan. An index with no level says why on Home and on its graph (`problemWords.ts`).

## US market
Agreed with the owner on 1 January 2027. A very small dropdown in the portfolio card says what the market is doing (`marketLabel`; words and colours by the owner, 2 January 2027): “US Open until 7:00 am” in green, “US Closed. After hours until 11:00 am” in red on white, “US Opening 12:30 am” in grey when nothing trades but it opens later today or tonight, “US Early trading until 12:30 am” in white, and “US Closed until Tue 12:30 am” in pale red at weekends and holidays. It opens a rundown of when the market opens and closes in the device's own time, and why it is closed. An unexpected closure shows even while it is folded. A button there opens a page with the hours before and after the main session, holidays, early closes, the day the hours move because clocks change, and key dates.

1. **Nights:** where the market opens in the evening or the small hours, the rundown names the night, such as Monday night, and the hours name the day, such as 12:30 am to 7:00 am Tue. Either alone misleads (`nightOf`, `marketWords.ts`).
2. **Holidays** are worked out by the New York Stock Exchange's rules (`domain/marketCalendar.ts`), so they never run out and work offline. The tests check them against every date it has published, 2026 to 2029. It adds a year each December.
3. **The exchange's own page** is read once a week by Insights (owner, 1 January 2027), because the page doesn't let another site's app read it. The steps list what the rules expect for the next month, and only a day that differs is written down, as a key date of the kind `hours`, which must have a link. It comes from an assistant, so it shows as a warning beside the usual hours and never replaces them.
4. **Key dates,** about a month ahead (owner, 1 January 2027), come with each look at the Trends, so they cost a few searches a week and need no new words in the user's task. Claude gives New York's date and time, and the app does the sums. The last list stays when a later look has none.
5. Prices, graphs and the Insights button don't use these holidays yet: to them a holiday is an ordinary day.

## Watchlist
A list on Home of about 5 items, such as Bitcoin, gold, the USD/AUD rate, or a stock not held. A coin is a separate item in each currency, US$ or A$ (owner, 29 December 2026; `createCoin`). A$ keeps the plain id, `crypto:BTC`, because coins had it first. A US stock can be watched in A$ too, as `stock:DEMO1/AUD` (`createStockInHome`; owner, 29 December 2026). It has no feed: its price and history are the stock's own, converted, and trades never belong to it. The user edits it in the app, and puts it in order by dragging a handle. Every list the user can order works this way, never with up and down arrows.

## Assets
Agreed with the owner on 30 December 2026. An asset is anything the user values by hand. Any number, with any name. The app ships with none, and no asset type is built in.

1. **On Home,** under Shares, a card that folds away with the total in its heading. Each row has the name, the date of the latest valuation and the value, and opens the asset. Edit opens the list, where they are added and put in order by dragging.
2. **An asset's page:** the value now, the change since the valuation before, the graph, Add valuation, then every valuation, newest first: date, change, value, and its comment under them. Tapping one opens it to correct or delete.
3. A valuation has a date, a value and an optional comment. An older date is allowed, a future one isn't. One over 1.5 times its neighbour, or under 1/1.5, needs a second tap (`unusualBeside`).
4. A value holds until the next valuation, so the line is stepped. An asset counts from its first valuation, and that first value is never a gain (`assetsChange`).
5. Profit, today's change and the summary for an assistant are about the portfolio only.

## Charts
1. Ranges at every level: 1D, 5D, 1M, 6M, YTD, 1Y, 5Y, ALL.
2. **Portfolio** (Graph on Home): three buttons, Portfolio, Assets and Total (owner, 30 December 2026). Profit opens from the profit row on Home, and cash from Cash. All are zoomed by pinching and moved by dragging. Green upright lines are money in, red ones money out, with amounts, added up by month or year when zoomed out.
   - The value's headline is what the stocks made or lost, not the change in value, because a deposit would look like a gain.
   - Profit is stocks, sales included, with dividends and other fees on their own dates (`incomeBetween`; owner, 2 January 2027), so its last point equals Total profit and the card's gain on ALL (`withIncome`). Money in or out never changes it. The Shares list and a stock's own screen count the dividends matched to that stock (`dividendsByStock`, `summaryWithIncome`). The unlocked summary for an assistant leaves them out, as it says.
   - Its gain is Home's own sum (`summarise`, `withIncome`), not the graph's last point less its first. That misses the first day of trading, and counts what an "Already hold" stock made before it was added.
   - 5D is the last five US sessions, measured from the close before them, on every screen (`rangeDay`, `rangeStart`). A date on the device can't say which session is the newest.
   - With a broker's file, cash comes only from the records, and an override shows only as the last point. Without one it starts at the first typed balance, and the screen says so.
   - A stock with no price that day counts at cost, and is named.
   - 1D and 5D share one download for each stock, fetched when the app opens and kept on the device. Saved prices show at once, with their age, and update behind (owner, 29 December 2026). They count as fresh for 30 minutes (5 on a stock's own chart), and for as long as the market stays closed. Until every stock is updated, the total is drawn only as far as the oldest goes, so it never mixes days.
3. **Stock:** hours without prices take no room, so the line always fills the width (owner, 29 December 2026). Previous close line, left off when it would squash the prices, high, low, volume, after-hours, and a "My holdings" box. Prices outside the main session are drawn thinner and fainter than the main line, in its colour (owner, 1 January 2027). The dashed line crosses all three parts.
4. The space under the line is shaded. Vertical lines mark the times, with strong contrast above and below the line. The high and low are marked with an arrow and their value, placed to fit any screen shape. Pressing and holding shows an upright and a level line, with a large dot where they cross. The label gives the time, the price and, on a stock's own chart, the change from the first point drawn (owner, 1 January 2027). On 1D that can differ from the headline, which counts from the previous close. Volume isn't in the label. Portfolio and asset graphs leave the change out, because money in or out would look like a gain.
5. Home and every chart share one range, which starts on 1D at each opening. 1D includes the hours outside the main session. Free history leaves those hours out, so the app fills them with prices it saw while open. Until the main session has been downloaded, a 1D graph waits rather than draw those alone. If the download fails, it draws them and says that is all it has (`isPatchy`, 0.17.1).
6. The dashed line is the previous close (1D), the user's average price, or for something not held, the price at the start of the range. Its name and price sit on the graph beside it, such as "Avg price US$33.55", with no words under the graph (`placeLabel`, which keeps clear of the other labels; owner, 29 December 2026). When it is too far from the prices to draw, or zoomed out of view, its name and price sit at that edge with an arrow, because leaving it out looked like a fault (owner, 29 December 2026). Switches for volume, highs and lows, the dashed line, time lines and cash lines are shared by all charts and remembered on the device. Reset restores them and the zoom.
   On a phone or tablet held upright, the chart takes whatever height is left, so the buttons under it end at the bottom of the screen. Lines that can be empty keep their place, so nothing jumps between stocks (owner, 29 December 2026).
7. Keep the charts above simple. Everything more goes in the full-screen **Analysis** chart, opened from a stock:
   - Four modes, one at a time: Price, My holding, Compare (up to three others, from 0%) and Ratio.
   - It draws daily prices in the stock's own currency, and Compare and Ratio put the others in that currency too. My holding is in A$. Averages, Bollinger Bands and RSI are worked out in the app from the full history of closes.
   - Its choices are in backups and sync (owner, 29 December 2026). Price alerts were removed in 0.23.0 (owner, 30 December 2026): with no server, they worked only while the app was open.
   - Information only, never advice.

## First-run setup
A step-by-step guide opens on first use, for every user. One step per screen, in plain words, with a tick when each is done.

1. **Add to Home Screen.** Comes first, because on an iPhone or iPad the Home Screen app keeps its data apart from Safari's, and is exempt from Safari deleting a site's data after 7 days of use without a visit (DOCUMENTED: webkit.org/tracking-prevention). On Android the icon shares the browser's data (DOCUMENTED: web.dev/articles/webapks), so the reason given differs by device (`installReason`). Never call it "more secure": the data is no more locked than in the browser. Skipped if the app already runs from there.
2. **New here, or restoring?** Restoring asks for the backup and its passphrase, then only for what a backup leaves out: the price keys.
3. **Finnhub key** for live US stock prices. Links to the sign-up page, then tests the pasted key. UNVERIFIED: which personal details sign-up asks for.
4. **Twelve Data key** for price history and the live exchange rate. Tested the same way.
5. **Financial Modeling Prep key** for indicators (owner, 1 January 2027). Optional, and tested the same way. The indicators themselves are chosen on Home.
6. **Backup passphrase.** Four suggested words, or the user's own, always visible, with a tick that must be given that it is saved, and a clear warning that it cannot be recovered.
7. **Choose where backups go:** a file on the device or iCloud Drive, which needs no account, or Google Drive.
8. **Positions and cash:** by hand or from a file.
9. **Assets and watchlist.**
10. **First backup.**
11. **Load statements from email automatically** (owner, 29 December 2026). Optional, and last because it needs Google Drive. The same steps are on the Statement inbox. They are the user's own Gmail filter, connectors and Claude, started by the words in `claudePrompt.ts`, which rely on `scripts/read-statement.ts` keeping its output. It needs a paid Claude plan and IG Australia. UNVERIFIED with those words on another person's account.

Rules:
- Start with an overview of every step: what it is for and how long it takes. It can be opened again from any step.
- The main button of a long screen stays in view (`MainAction`), and a long list folds away, so nobody has to guess that there is more below (owner, 29 December 2026).
- A step never moves on by itself after a success. It says so and waits for Next.
- Show the chosen passphrase in plain view, then have it typed or pasted once more in `PassphraseField`: a password box with a hidden username of "Muz Portfolio", so the device's password manager files it under the app's name and Face ID can fill it in (owner, 29 December 2026, as in Spend Analyser). Saving it with Face ID worked on the owner's own device; filling it in on a second one is UNVERIFIED.
- Every step can be skipped. After leaving part way, Home has a Finish setup button until the last step is reached (`setupLeftAt`). Someone who finished once never sees it again. The passphrase step is passed over after a restore, which already sets it. Closing the app loses nothing.
- Say what works without each step. Without a Finnhub key, for example, only crypto is live.
- Explain what each company will learn before sending the user to it.
- The same screens are used in Settings, so there is one version of each form.

## Look and devices
1. Dark theme.
2. iPhone portrait first. iPhone landscape and iPad in both directions must also work.
3. Runs as a Home Screen web app. No in-app lock: the device's own Face ID or passcode is enough.
4. Prices show in the stock's own currency (US$ or $), on Home, its page and its charts. Values, gains, costs and totals are in Australian dollars, shown everywhere in the app as plain $, and only other currencies are marked (`currencySymbol`; owner, 29 December 2026). The US of US$ is small and its $ is as large as the figure (`Amounts`; owner, 29 December 2026), except on the Analysis chart's price scale, which can't mix sizes. A$ is used only to name one of two versions of the same thing, such as Bitcoin or a stock in the watchlist (`currencyName`; owner, 30 December 2026). C$ is no longer offered (owner, 30 December 2026), but older data, backups and Yahoo's files can still hold it, so the app must keep reading and converting it. This brief writes A$ to be clear. So a stock's chart can show a different % from its row on Home, which includes the exchange rate (owner, 29 December 2026).
5. Times in the device's own time zone. Dates and times are stored in one standard form and shown in the device's own style. Australian English, and numbers in the Australian style, because the forms read typed amounts that way.
6. Undo is in the bar that follows a change, and in Settings, Changes (section 2). The steps last until the app closes, and a restore clears them.
7. Keep the home currency (AUD) in one setting in the code, not scattered through it, so another could be offered later. AUD is the only choice for now.
