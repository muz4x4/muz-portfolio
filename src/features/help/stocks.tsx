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
          <li>Choose what shows on the graph.</li>
          <li>The time it covers.</li>
          <li>Fill the screen with this price.</li>
          <li>Open the full-screen chart.</li>
          <li>What you hold, what you paid and your profit.</li>
          <li>Every trade, with its own profit.</li>
        </ol>
      </Illustrated>
    )],
    ['Buys and sells', (
      <Illustrated name="trades" label="The buys and sells of a made-up stock">
        <p>Each trade shows what it has made or lost. A sale takes the same share from each earlier buy, so the buys add up to the profit you still hold. Tap one to see all of it.</p>
      </Illustrated>
    )],
    ['Adding by hand', 'Tap the gear at the top of Home, then Add a trade. Start typing the stock’s name or ticker, and pick it. Choose Already hold for something you owned before using this app, and Buy or Sell for new trades. Use the total in Australian dollars from your broker.'],
    ['Deleting several at once', 'Open the stock, then My buys and sells. Under the list, tap Select several to delete, then tap the trades. It shows when you’ve typed two or more. Trades from your broker can’t be selected.'],
    ['Gains over time', 'A holding added with Already hold counts from the day you choose, because the app can’t know what it did before. To see further back, load your broker’s files or add the real buys with their dates.'],
    ['Stocks you’ve sold', 'A stock you no longer hold moves to No longer held on Home, under your holdings. Tap that line to open the list, and a stock to see its graph, buys and sells, and final profit. Brokerage is included. Dividends aren’t.'],
    ['Undo', (
      <>
        <HelpPicture name="undo" label="The bar after a change, with Undo" />
        <p>After a change, a small bar at the bottom says what changed, with Undo. It goes away by itself, or swipe it away.</p>
        <p>To undo later, tap the gear, then Changes. It lists each change with its time, so you can go back to before any one of them, or bring it back. The list lasts until you close the app or another device’s changes arrive, and doesn’t cover a restore.</p>
      </>
    )],
    ['Changing a trade from your broker', 'Open the stock, My buys and sells, and tap the trade. To change it, tap “correct this trade” in the small print. The app keeps your broker’s figures. To return to them, tap the gear, Changes, then Put back. Those stay listed after you close the app.'],
    ['A share split', 'Units don’t change by themselves. Edit the trades to the new number of units and keep the totals.'],
  ],
};
