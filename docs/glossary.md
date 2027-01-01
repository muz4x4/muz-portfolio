# Glossary

One word for one idea. Use these words in code, tests and comments. The types are in `src/domain/types.ts`.

| Word | Meaning |
| --- | --- |
| **indicator** | A market index, such as `^VIX`. A level, not money. Stored as a stock whose symbol starts with `^`. |
| **instrument** | Anything with a price: a stock, a coin or an exchange rate. The same coin in US$ and in A$ is two instruments. Gold is stored as a coin, `XAU`. A US stock followed in A$ is an instrument of its own too, `stock:DEMO1/AUD`, watched only, and priced from the stock (`pricedFrom`). |
| **home currency** | The currency totals are in: AUD. Names ending in `Home`, such as `totalHome`, are in it. |
| **trade** | One buy, sale or opening. |
| **opening** | A position held before the user started using the app. On screen: "Already hold". |
| **position** | The units held of one instrument and what they cost, worked out from its trades. |
| **broker check** | The holdings worked out the way a broker shows them, to compare. On screen: "IG check". |
| **split** | A share split or a reverse one: so many new units for so many old, from the start of a day. Not the **profit split**. |
| **latest day** | The day the change on 1D is for: the last one stocks traded. |
| **today's units** | Trades and prices from before a split, counted as if it had already happened. Names ending in `Now`, such as `unitsNow`, are in them. |
| **split record** | A broker's own rows for a split: a sale of everything and a new buy. Counted as the split, not as trades. |
| **left over** | What a split record leaves: part of a unit paid out in cash, or a fee. Counted with the profit on sales. |
| **split suggestion** | A split the app thinks the user hasn't entered, because old trades don't fit the daily prices, or a sale and a new buy look like a split record. Only ever a question. |
| **profit split** | Profit since the start, in its parts: sold, still held, dividends, and other fees and interest. |
| **income** | Dividends, and fees and interest that belong to no trade. A dividend is also part of its stock's profit where the broker's line names it. |
| **holding** | A position as Home shows it, with its value and gain. |
| **portfolio** | In the code, everything the user has entered, which is what a backup holds. On screen, only shares and cash. |
| **asset** | Something the user values by hand, such as a home. Never a share or cash. |
| **valuation** | What an asset was worth on one date, with an optional comment. |
| **total assets** | The portfolio as shown on screen, plus every asset. |
| **change log** | When each trade, deletion and the watchlist last changed. Used to merge two devices. |
| **movement** | Cash that came in or left for any reason except a trade. On screen: "Money in", "Money out", "Dividend" or "Other". |
| **direction** | Whether a movement added to cash or took from it. |
| **cash record** | What cash should be, worked out from every movement and trade. |
| **override** | A cash figure the user typed in place of the one worked out from their broker's files. |
| **trade plan** | The shares to sell for an amount of cash, or to buy with it. Never a trade until the user makes it. |
| **stretch** | How overbought or oversold a share is, from RSI and its Bollinger Bands together: 1 to −1. |
| **lean** | How far a trade plan moves a share from its even part: twice as much at 1, half at −1. |
| **even part** | What a share would get of an amount split by value alone. |
| **settling** | Too soon after a big move to sell, or to buy. |
| **planned amount** | What was last chosen on Cash and shares. A choice, so it syncs. |
| **cash goals** | How much cash the user likes to keep, and what they take out. On screen: "your cash rules". |
| **cash check** | The balance the user typed, set against the cash record, with how recent the broker's file is. |
| **statement** | IG's daily PDF: the trades, payments, cash and holdings of one day. |
| **sold stock** | A stock once held and since sold completely. Listed on Home as No longer held. |
| **deal code** | The short trade reference on a statement, which is the last 9 characters of the full one. |
| **slip** | A broker's page for one trade, read from a screenshot. Its trade counts as typed until the broker's own record replaces it. |
| **accepted account** | A broker account whose statements the user has said belong here. Kept as a fingerprint, never a name. |
| **freshness** | How recent that file is: fresh, ageing or old. On screen it is the colour of a number. |
| **money summary** | What went in, came out and was made, set against what there is now. |
| **gap** | What there is now, less what the records explain. Balanced means less than a dollar. On screen: "unexplained". |
| **broker name** | What a broker's files call a stock. The app remembers which instrument each one is. |
| **import plan** | What loading some files would add, correct and skip, and what to ask first. Nothing is saved until the user agrees. |
| **source** | Whether an entry was typed or came from a file. The file has the final word. |
| **quote** | The latest price of an instrument, in the same shape from every provider. Never "tick" or "price update". |
| **extended** | A price from outside the main session: pre-market, after hours or overnight. Never in a total. |
| **typed price** | A price the user enters, for something no feed covers. |
| **close** | The last price of a day's main session. |
| **daily series** | Closes for many days. |
| **intraday** | Prices a few minutes apart, for the 1D and 5D charts. |
| **portfolio history** | What the portfolio was worth, made and held in cash at past moments, worked out from the records and prices. |
| **flow** | Money in or money out as a graph shows it, added up by day, month or year. |
| **volume** | Units traded in a day, or in one step of an intraday chart. |
| **sample** | A price kept from the live feed every five minutes, to fill the hours intraday history leaves out. |
| **rate** | Home currency for one unit of another currency. |
| **range** | The period being looked at: 1D, 5D, 1M, 6M, YTD, 1Y, 5Y or ALL. |
| **gain** | How much the stocks made or lost over a range, sales included, leaving out money added or taken out. |
| **most invested** | The most money that was in shares at once over a range. A gain's percentage is measured against it. |
| **lookup** | How far a search for a stock has got. |
| **ticker display** | One live price and its chart, filling a screen that stays on. |
| **period** | How far back the ticker display goes: 1H, 4H, 1D or 1W. Each ticker has its own, unlike the shared **range**. |
| **analysis** | The full-screen chart of one stock, in one of four modes: price, holding, compare or ratio. |
| **indicator** | A line worked out from closes: a moving average, Bollinger Bands or RSI. |
| **ratio** | One stock's price divided by another's. |
| **provider** | One company's price service, behind a shared interface. |
| **covered** | Offered by a provider. |
| **workspace** | One set of data with its own prices. There are two: the user's own, and the demo. |
| **lock** | The key made from the backup passphrase. |
| **device file** | One device's own encrypted copy in Google Drive. Only that device writes it, and the others merge it in. |
| **insights** | One market summary, written by the user's own assistant. It arrives as a row of the Insights sheet. |
| **trends** | What has been building over weeks and months, written by the user's own assistant. A `week` or a `month` look, which is the longer one. |
| **key date** | Something ahead that could move the market or what is held, found by the user's own assistant. Its date and time are New York's. |
| **special day** | A holiday or an early close of the US market, worked out by the exchange's rules. |
| **yardstick** | A fund or index that stands for an idea in the trends, so its price can show how the idea went. |
| **wishes** | What the user wants in their insights, in their own words. On screen: "Guide my Insights". |
| **mover** | Something held or watched with a line of its own in the insights, because it moved a lot or made the most difference. |
| **statement inbox** | A Google Sheet the app makes in Drive, so an assistant can pass it broker statements, one a row. Not encrypted. |
| **clean statement** | One in the inbox that is proved right, so it can load with nobody looking: known account and stocks, and cash that agrees to the cent. |
| **doubt** | Why a statement in the inbox needs the user. |
| **loaded statement** | A clean statement that has just loaded by itself, with which trades and cash lines on it were new. |
| **settled** | Said of a statement in the inbox that has been loaded or left out, so it never loads by itself again. |
| **summary** | A plain text file the app can keep in Drive for an assistant to read. Not encrypted. Off until the user turns it on. |
| **original** | What a broker's file gave for a trade that the user has corrected since. |
| **removed trade** | A broker's trade that the user deleted, kept so it can be put back. |
| **step** | One change that Undo can take back. |
| **change notice** | The bar that says what the user just changed, with Undo. |
| **choice** | Something the user has chosen that isn't money, such as a chart option. Backed up and synced one by one. |
| **shared history** | The daily prices that devices and file backups pass on, so they aren't all downloaded again. |
| **unfinished backup** | One that began and hasn't ended, because the app was left or closed part way. |
| **sync record** | What merging needs beyond the portfolio: the times of replaced versions, noted changes, clashes and set-aside sales. |
| **version** | One record as one device last left it. A deletion is a version too. |
| **clash** | Two different changes to one record, made on devices that hadn't seen each other's. The user picks. |
| **set aside** | A sale that doesn't fit the other trades after a merge. Kept, but in no total. |
| **join** | Start sharing through Drive, after the user has seen what is already there. |
| **due / overdue** | Something has changed since the last backup, and for three days or more. |
