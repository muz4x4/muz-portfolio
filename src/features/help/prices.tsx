import { Illustrated } from './HelpPicture';
import styles from './help.module.css';
import type { HelpSection } from './types';

export const prices: HelpSection = {
  title: 'Prices and watchlist',
  topics: [
    ['What $ means', 'A plain $ is always Australian dollars. Other currencies are marked, such as US$. When the same thing comes in two currencies, the Australian one is named A$. A price shows in the stock’s own currency, and so do its charts. What you hold, your gains and your totals are in Australian dollars, so they also move with the exchange rate.'],
    ['Before and after hours', 'These prices show separately and never count in your totals. On a stock’s 1D graph they’re a thinner, fainter line, and only hold prices the app saw while it was open. Your portfolio’s graphs leave them out.'],
    ['A price in amber', 'It’s old, or you typed it yourself. A missing price is left out of the total, never counted as zero.'],
    ['Your watchlist', (
      <Illustrated name="watchlist" label="The watchlist, with a handle on each item">
        <p>Tap Edit beside Watching on Home. Type a name or ticker to add one, and tap the cross to remove one. To change the order, drag an item by its handle.</p>
      </Illustrated>
    )],
    ['Indicators', 'These are market levels at the bottom of Home, such as the S&P 500 (^GSPC). Tap Add or Edit there to choose them and put them in order, and tap one for its graph. They need a third free key, from Financial Modeling Prep. Its free plan has the nine indexes listed there, and there’s one level a day, so 1D has no graph. If one has no level, Home says why. They’re levels, not money, so they show no currency and never count in your totals.'],
    ['Coins, gold and exchange rates', 'A coin such as Bitcoin can be followed in US$, in Australian dollars (A$), or both, as separate items. So can gold, priced by the ounce. Its 1D graph only holds prices the app saw while it was open. USD/AUD is what one US dollar costs in Australian dollars, and AUD/USD is the other way round.'],
    ['A US stock in Australian dollars', 'Type its ticker when you add to your watchlist, then pick the one marked “in A$”. It’s worked out from the US price and today’s exchange rate, so its graph moves with the dollar as well as the stock. It’s only for watching: add trades to the stock itself.'],
  ],
};

export const graphs: HelpSection = {
  title: 'Graphs',
  topics: [
    ['Your whole portfolio', (
      <Illustrated name="graph" label="A year of a portfolio’s value, with money in and out marked">
        <p>Tap Graph on Home, then Portfolio, Assets or Total. Portfolio is your shares and cash. Total adds your other assets. Green upright lines are money you put in, and red ones money you took out. The figure under the total is what your stocks made or lost, so a deposit never looks like a gain. Neither does adding an asset.</p>
        <p>For your profit over time, open the arrow beside Profit on Home. For your cash, tap Cash.</p>
        <p>On days with no price, a stock counts at what you paid.</p>
      </Illustrated>
    )],
    ['Moving around', (
      <ol key="moving" className={styles.points}>
        <li>Pinch to zoom, or use − and +. Drag sideways to move.</li>
        <li>Press and hold to see the price at any moment. On a stock’s graph you also see how far it is up or down since the graph’s start.</li>
        <li>Show or hide chooses the extras, such as volume, and the app remembers.</li>
        <li>Reset puts everything back.</li>
      </ol>
    )],
    ['Dividends', 'A green upright line on a stock’s graph marks each dividend, with its amount in Australian dollars and the date. Press and hold on a line for the exact amount. When there’s no room for every amount, the lines stay. Turn them off with Show or hide, Dividends. They show on 5D and longer, because the app knows the day a dividend arrived but not the time. The app finds them by the stock’s name in your broker’s file, so one you typed isn’t shown.'],
    ['The dashed line', 'Its name and price are on the graph beside it: yesterday’s close, your average price, or where the graph starts. If it’s too far away to fit, only its name and price show, at the top or bottom, with an arrow pointing towards it.'],
    ['Ticker display', (
      <Illustrated name="ticker" label="Bitcoin filling the screen">
        <p>Open a stock, coin or rate and tap Ticker display. Its live price and graph fill the screen, which stays on until you tap Minimise.</p>
        <p>When the price changes, the digits that changed turn green if it rose or red if it fell, and stay that way until the next change.</p>
        <p>Tap the screen to choose 1H, 4H, 1D or 1W. The buttons fade by themselves, and each ticker keeps its own choice. Show or hide beside them has the same extras as the other graphs, and changes them all. A stock’s 1H stays empty while its market is closed. Keeping the screen on needs iOS or iPadOS 18.4 or later, and uses more battery.</p>
      </Illustrated>
    )],
    ['Analyse a stock', (
      <Illustrated name="analyse" label="The full-screen chart, with Bollinger Bands and RSI">
        <p>Open a stock and tap Analyse. The buttons along the top choose the price, your holding’s value with each buy and sale, a comparison with other stocks, or a ratio of two.</p>
        <p>Options adds candlesticks, averages, Bollinger Bands and RSI, and What’s this? explains them.</p>
      </Illustrated>
    )],
  ],
};
