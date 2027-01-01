import { HelpPicture, Illustrated } from './HelpPicture';
import styles from './help.module.css';
import type { HelpSection } from './types';

export const stocks: HelpSection = {
  title: 'Stocks and trades',
  topics: [
    ['A stock’s own screen', (
      <Illustrated name="stock" label="A stock’s screen, with its parts numbered">
        <ol className={styles.points}>
          <li>Go to the next stock, or the one before.</li>
          <li>Read what your newest Insights says about this stock. It’s there only when they say something about it.</li>
          <li>Choose what shows on the graph.</li>
          <li>The time it covers.</li>
          <li>Fill the screen with this price.</li>
          <li>Open the full-screen chart.</li>
          <li>What you hold, what you paid and your profit.</li>
          <li>Every trade, with its own profit.</li>
        </ol>
      </Illustrated>
    )],
    ['Buys, sells and dividends', (
      <Illustrated name="trades" label="The buys, sells and dividends of a made-up stock">
        <p>Each trade shows what it has made or lost. A sale takes the same share from each earlier buy, so the buys add up to the profit you still hold. Tap one to see all of it.</p>
        <p>Dividends are in the same list, in green, when your broker’s file names the stock. The Buys, Sells and Dividends buttons choose what the list shows, and the app remembers.</p>
      </Illustrated>
    )],
    ['Adding by hand', 'Tap the gear at the top of Home, then Add a trade. Start typing the stock’s name or ticker, and pick it. Choose Already hold for something you owned before using this app, and Buy or Sell for new trades. Use the total in Australian dollars from your broker.'],
    ['Deleting several at once', 'Open the stock, then My buys, sells and dividends. Under the list, tap Select several to delete, then tap the trades. It shows when you’ve typed two or more. Trades from your broker can’t be selected.'],
    ['Gains over time', 'A holding added with Already hold counts from the day you choose, because the app can’t know what it did before. To see further back, load your broker’s files or add the real buys with their dates.'],
    ['Stocks you’ve sold', 'A stock you no longer hold moves to No longer held on Home, under your shares and assets. Tap that line to open the list, and a stock to see its graph, buys, sells, dividends and final profit. Brokerage is included. Dividends are too, when your broker’s file names the stock.'],
    ['Undo', (
      <>
        <HelpPicture name="undo" label="The bar after a change, with Undo" />
        <p>After a change, a small bar at the bottom says what changed, with Undo. It goes away by itself, or swipe it away.</p>
        <p>To undo later, tap the gear, then Changes. It lists each change with its time, so you can go back to before any one of them, or bring it back. The list lasts until you close the app or another device’s changes arrive, and doesn’t cover a restore.</p>
      </>
    )],
    ['Changing a trade from your broker', 'Open the stock, My buys, sells and dividends, and tap the trade. To change it, tap “correct this trade” in the small print. The app keeps your broker’s figures. To return to them, tap the gear, Changes, then Put back. Those stay listed after you close the app.'],
    ['Share splits', (
      <>
        <p>A 10-for-1 split gives you 10 units for every one, each worth a tenth. A 1-for-10 reverse split does the opposite. What you paid stays the same.</p>
        <p>The app’s price feeds don’t announce splits, so check with your broker, then add it. Open the stock, then My buys, sells and dividends, then Add a share split. Enter the new and old units, and the first day at the new price. Your trades stay as they were and are counted in the new units.</p>
        <p>If your older buys don’t fit the prices on record, Home asks whether there was a split. It can’t notice one for a holding added with Already hold.</p>
        <p>Some brokers, IG included, record a split as a sale of everything and a new buy. That looks like a real sale, so Home asks if it was a split. Say yes by saving it, and the two count once, as the split. Your average price goes back to what you really paid.</p>
      </>
    )],
  ],
};
