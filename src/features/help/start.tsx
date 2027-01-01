import { HelpPicture, Illustrated } from './HelpPicture';
import styles from './help.module.css';
import type { HelpSection } from './types';

/** The first two sections are also the app's entry on the Muz Apps page, so change both together. */
export const benefits: HelpSection = {
  title: 'Why you’ll like it',
  lead: (
    <>
      <HelpPicture name="ipad" label="On an iPad: the total and every holding, beside a stock’s graph" />
      <ul className={styles.points}>
        <li><strong>Private.</strong> No ads, no tracking and no account with us. What you hold stays on your device.</li>
        <li><strong>The real figure.</strong> See what you’ve made or lost in Australian dollars, with the stocks you’ve sold and the exchange rate included.</li>
        <li><strong>Insights: why your shares moved.</strong> Your own Claude writes a short read on the market, the biggest moves in what you hold and watch, and the reasons, at the times you choose. It’s optional. It needs a paid Claude account, some setup, and Google Drive connected, where a list of what you hold is kept for Claude to read.</li>
        <li><strong>Everything on one screen.</strong> Your total, then each stock, largest first, over any time from a day to all of it.</li>
        <li><strong>Your other assets too.</strong> Add a home, a car or anything else, and see how its value and your total change over time.</li>
        <li><strong>Little typing.</strong> Load your files, statements and screenshots from IG. What’s already there is skipped.</li>
        <li><strong>Works offline,</strong> with the last known prices.</li>
      </ul>
      <p className={styles.tested}>Tested with IG Australia share trading accounts. With another broker, load a Yahoo Finance file or add trades by hand.</p>
    </>
  ),
  topics: [],
};

export const features: HelpSection = {
  title: 'Features',
  lead: (
    <>
      <div className={styles.row}>
        <HelpPicture name="home" label="Home: the total, and each holding" />
        <HelpPicture name="analyse" label="Analyse: a full-screen chart with bands and RSI" />
        <HelpPicture name="ticker" label="Ticker display: one price, full screen" />
      </div>
      <ul className={styles.points}>
        <li>Live US stock, Bitcoin, gold and exchange rate prices</li>
        <li>A watchlist, apart from what you hold</li>
        <li>Indicators: market levels such as the S&amp;P 500 at the bottom of Home, each with its graph</li>
        <li>Graphs of your portfolio, your profit, your cash and each stock</li>
        <li>Any number of assets, each with its own graph, dated valuations and comments</li>
        <li>Total assets, always on Home, with its own graph</li>
        <li>A full-screen chart with averages, Bollinger Bands, RSI and comparisons</li>
        <li>A ticker display that keeps your screen on</li>
        <li>Cash to the cent, and all the money you’ve put in and taken out</li>
        <li>A slider that works out which shares to sell for cash, or to buy with it, and why</li>
        <li>Stocks you’ve sold, with their final profit</li>
        <li>A check of your holdings against IG’s own figures</li>
        <li>Undo for every change</li>
        <li>Locked backups to a file. Google Drive backup and sync between devices too, once Muz has added your Google account</li>
        <li>Insights: a short market summary each trading morning, written by your own Claude</li>
        <li>Trends, in Insights: once a week, your own Claude writes what has been building over the past months, and why your shares have been moving</li>
        <li>Risk, in Insights: how long your money could last at what you take out each month, your biggest holdings, and which shares fall together</li>
        <li>A demo with made-up data</li>
      </ul>
    </>
  ),
  topics: [],
};

export const gettingStarted: HelpSection = {
  title: 'Getting started',
  topics: [
    ['Look around first', 'Tap Try the demo when you first open the app. Later, tap the gear, then Demo. It has made-up companies and moving prices, and never touches your own data. An orange bar shows while it’s on, with a button to go back.'],
    ['Set it up', (
      <Illustrated name="welcome" label="The welcome screen, with Try the demo, Set up and Restore">
        <ol className={styles.points}>
          <li>Add the app to your Home Screen before you enter anything. On an iPhone or iPad, tap Share, then Add to Home Screen. Then open it from its new icon.</li>
          <li>Tap Set up, and follow the steps. It takes 15 to 30 minutes.</li>
          <li>Skip any step you like. To come back, tap Finish setup on Home. The guide is always in Settings too.</li>
        </ol>
      </Illustrated>
    )],
    ['Why add it to your Home Screen', (
      <ol className={styles.points}>
        <li><strong>Your data is less likely to be lost.</strong> On an iPhone or iPad, Safari can delete a website’s data if you use Safari for 7 days without opening that site. Apps on the Home Screen are left out of that.</li>
        <li><strong>Its data is kept apart.</strong> On an iPhone or iPad, the app’s data is separate from Safari’s. On Android it’s shared with the browser, so clearing the browser’s data can delete it.</li>
        <li><strong>You get the full screen.</strong> There’s no address bar and no tabs.</li>
      </ol>
    )],
    ['Still make backups', 'An icon doesn’t lock your data or replace a backup. Removing the app from your Home Screen can delete everything on that device.'],
    ['Free price keys', 'Live prices and graphs need two free keys, which are like passwords for a price service. Finnhub gives live US stock prices. Twelve Data gives past prices and the exchange rate. A third, from Financial Modeling Prep, is only for Indicators, such as the S&P 500. Setup asks for all three, and you can skip any. To add one later, tap the gear, then Price keys. It links to each sign-up page and tests the key you paste. If Google won’t let you sign up from the app’s own icon, open the link in Safari or Chrome.'],
    ['The first graphs', 'The free Twelve Data plan allows only a few requests a minute, so the first graphs of a dozen stocks can take a few minutes to fill in. After that they’re kept on your device and open at once. When the US market has traded since, a 1D or 5D graph shows the saved prices, says how old they are, and updates by itself in a minute or two.'],
  ],
};

export const findingYourWay: HelpSection = {
  title: 'Finding your way',
  topics: [
    ['The top line', (
      <>
        <HelpPicture name="top-line" label="The top line of Home, with its buttons numbered" />
        <ol className={styles.points}>
          <li><strong>Version.</strong> It turns blue when a new one is ready.</li>
          <li><strong>Backup light.</strong> Green, yellow or red. Tap it to back up.</li>
          <li><strong>The eye.</strong> Hides your dollar amounts, for when someone is looking.</li>
          <li><strong>Help.</strong> This page.</li>
          <li><strong>The gear.</strong> Settings. On a phone it’s at the top of every other screen too.</li>
        </ol>
        <p>Once Google Drive is connected, how your sync is going shows beside the light. So does Insights, once you set it up. It’s green when there’s one you haven’t read.</p>
      </>
    )],
    ['Home', (
      <Illustrated name="home-parts" label="Home, with its parts numbered">
        <ol className={styles.points}>
          <li>Your portfolio: your shares and cash, with how your shares have moved under it.</li>
          <li>Your cash. Tap it to change it, or to see money in and out.</li>
          <li>Graphs of your portfolio, your assets and the total.</li>
          <li>Your profit since the start, folded away.</li>
          <li>Total assets: your portfolio plus your other assets. It shows once you add an asset.</li>
          <li>The time everything on this screen covers. It starts on 1D each time you open the app, or come back after half an hour. On any other choice, the words above it turn yellow, so you don’t take an older loss for today’s. On weekends and US holidays, 1D names the last day shares traded, such as Thu 31 Dec (US).</li>
          <li>Tap the heading to fold the list away, and again to open it.</li>
          <li>Value or Price chooses which goes on top, in large print: what each holding is worth in Australian dollars, or its price. Held shows its value with the profit on only what you still hold, against your average price, whatever time you choose above. The app remembers your choice.</li>
          <li>Tap to change the order: largest value first, biggest profit first, or ticker from A to Z. Profit is in dollars, over the time chosen above, so on ALL it’s since you started. The app remembers your choice.</li>
          <li>One holding: its value and price, how old the price is, and its change. Tap it for more.</li>
        </ol>
      </Illustrated>
    )],
    ['When the US market is open', (
      <>
        <p>The small line at the bottom of the Portfolio card says what the US market is doing, on your own clock: green for open, white for early trading before it opens, red on white for after hours once it has closed, grey when it opens later today or tonight, and pale red when it stays closed, such as at a weekend. Tap it for when it opens and closes in your own time, and why it’s closed, such as a holiday. In Australia it opens late at night, so it names the night and the day it ends.</p>
        <p>Then tap Holidays and key dates for the hours before and after the main session, the next holidays and early closes, and the day your hours move because US clocks change. This works offline.</p>
        <p>Key dates come from Insights, if you use it: interest rate decisions, inflation figures and your companies’ profit reports, about a month ahead. Once a week, it also reads the New York Stock Exchange’s own page. If that shows a closure the app didn’t expect, such as a day of mourning, the card warns you, and that page has the link. Claude can be wrong, so check it.</p>
      </>
    )],
    ['Further down Home', (
      <Illustrated name="home-lists" label="Assets, a stock no longer held, and the watchlist">
        <p>Under your shares are your assets, the stocks you’ve sold, and the prices you’re only watching. What you’re watching never counts in a total. Tap a heading to fold a list away.</p>
      </Illustrated>
    )],
    ['Settings', (
      <Illustrated name="settings" label="The Settings screen">
        <p>Tap the gear for everything you don’t need every day: backups, loading files, price keys, adding a trade by hand, and putting back something you changed.</p>
      </Illustrated>
    )],
    ['On a wide screen', 'On an iPad, Home stays on the left and what you open shows beside it.'],
  ],
};
