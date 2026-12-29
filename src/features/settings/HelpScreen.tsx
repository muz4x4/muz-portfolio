import { type ReactNode, useRef, useState } from 'react';
import { ScreenHeader } from '../../ui';
import { DataGuides, KeepUpToDate } from '../guides';
import { OwnRiskLine } from '../OwnRiskLine';
import { goBack } from '../router';
import styles from './help.module.css';

interface Section {
  title: string;
  topics: [title: string, text: ReactNode][];
}

/** One page of basics. Change it only when one of these facts changes (see CLAUDE.md, section 8). */
const SECTIONS: Section[] = [
  {
    title: 'About the app',
    topics: [
      ['What it does', 'Watches your stocks and cash in Australian dollars. It never trades. Prices can be wrong or late, and nothing here is financial advice.'],
      ['What’s left out', 'Tax and debts. Dividends and fees never count in a stock’s gain. They show on Money in and out when they come from a file or you type them.'],
      ['Where your data is', 'Only on this device, unless you connect Google Drive, which holds a locked copy. The Statement inbox, if you make one, is a sheet in your Drive that isn’t locked. Clearing browser data or losing the device loses it, unless you have a backup.'],
      ['Offline', 'The app opens with the last known prices and every change is saved on this device. Prices and any sync catch up when you’re back online.'],
      ['Updating', 'New versions download by themselves, and the app switches by itself when you open it, come back to it, or haven’t touched it for 10 seconds. It waits if you’re in the middle of something. When the version on Home turns blue, tap it to choose Update or Later.'],
    ],
  },
  {
    title: 'Loading files',
    topics: [
      ['From IG or Yahoo', <>Download your history from their website, then in this app tap the gear at the top of Home, and Load files. Choose all the files at once, tap Process, check what it found, and save.<div className={styles.guides}><DataGuides /></div></>],
      ['Keeping up to date', <KeepUpToDate key="routine" />],
      ['From IG screenshots', 'To be up to date the day you trade, open each trade in IG so all its details show, and take a screenshot. Choose them all at once in Load files. Your device reads them, you check each one, and only the details are kept, never the picture. IG’s next statement or file replaces them with its own record. Photos of a screen are often misread, so use screenshots. The first time needs the internet.'],
      ['If a statement won’t paste', 'Some phones and tablets don’t let a web app take a pasted file. In Mail, press and hold the attachment, save it to Files, then tap Choose files.'],
      ['Statements that load themselves', 'An assistant such as Claude can read IG’s emailed statements and add them to the Statement inbox, a sheet in your Google Drive that isn’t locked. You need your own paid Claude account, and it reads IG Australia’s share trading statements only. Tap the gear, Google Drive, Statement inbox, and How to load statements from email automatically. To load them when you open the app, turn on Load clean statements by themselves. You get a message with Undo. A statement with a new stock, a new account or cash that doesn’t agree to the cent waits for you there.'],
      ['Loading again later', 'Load any file or statement again, in any order. Trades you already have are skipped, and only new ones are added.'],
      ['When a file and a typed trade differ', 'The file has the final word and replaces what you typed. If the app isn’t sure they’re the same trade, it asks you.'],
    ],
  },
  {
    title: 'Stocks and trades',
    topics: [
      ['Adding by hand', 'Tap the gear at the top of Home, then Add a trade. Start typing the stock’s name or ticker, and pick it. Choose Already hold for something you owned before using this app, and Buy or Sell for new trades. Use the total in Australian dollars from your broker.'],
      ['Gains over time', 'A holding added with Already hold counts from the day you choose, because the app can’t know what it did before. To see further back, load your broker’s files or add the real buys with their dates.'],
      ['Stocks you’ve sold', 'A stock you no longer hold moves to No longer held on Home, under your holdings. Tap that line to open the list, and a stock to see its graph, buys and sells, and final profit. Brokerage is included. Dividends aren’t.'],
      ['Undo', 'After a change, a small bar at the bottom says what changed, with Undo. It goes away by itself, or swipe it away. To undo later, tap the gear, then Changes. It lists each change with its time, so you can go back to before any one of them, or bring it back. The list lasts until you close the app or another device’s changes arrive, and doesn’t cover a restore.'],
      ['Changing a trade from your broker', 'Open the stock, My buys and sells, and tap the trade. To change it, tap “correct this trade” in the small print. The app keeps your broker’s figures. To return to them, tap the gear, Changes, then Put back. Those stay listed after you close the app.'],
      ['A share split', 'Units don’t change by themselves. Edit the trades to the new number of units and keep the totals.'],
    ],
  },
  {
    title: 'Cash and money',
    topics: [
      ['Cash', 'Once you’ve loaded your broker’s Transactions file, cash works itself out from your files, plus any trades and payments you add. Without a file, tap Cash and type the balance. Then a trade changes it only if you tick Update cash too.'],
      ['Is my cash right?', 'Compare it with your broker’s own cash figure. If they differ, something is missing, so load newer files. Its colour shows how old the files are: green is under a week, yellow up to 30 days, and red older.'],
      ['Use my own figure', 'A box on Cash, off to start with. Tick it to type a figure that’s used in place of the one from your files. The app shows how far apart the two are, to the cent. Untick it to go back. Past balances always come from your files.'],
      ['Money in and out', 'Open it from Cash. It lists what you’ve put in, such as deposits, and what you’ve taken out, such as pension payments, with a total for each. Beside them is the profit or loss on your investments.'],
      ['An unexplained amount', 'What went in, less what came out, plus profit should equal what you have now. Any difference shows as unexplained. It usually means a payment, trade or dividend is missing, or the cash you typed is out of date. When cash is worked out from your files there’s nothing separate to check, so compare it with your broker’s figure.'],
    ],
  },
  {
    title: 'Your profit figures',
    topics: [
      ['Total profit', 'Tap the arrow on the Portfolio card on Home to see it, with Sold and Still held. It’s what your stocks have really made or lost in Australian dollars since the start: what they’re worth now, less all you paid for them, plus all you got from sales. Money you put in or take out never changes it.'],
      ['Sold', 'The profit already made on what you sold: what you got, less the average you had paid for those units.'],
      ['Still held', 'The profit so far on what you still own: its value now, less the average you paid. It moves with the price and the exchange rate, and becomes Sold when you sell.'],
      ['Where they show', 'On Home, once you’ve sold something. They count from the start whatever range you choose, while the change under your total covers only that range.'],
      ['What’s counted', 'The Australian dollar totals from your broker’s files or your own entries, so fees inside those totals count. Dividends, interest and cash don’t.'],
      ['Average cost', 'Each buy blends into one average price, as IG does. A sale leaves the average alone. Matching sales to your oldest units first would move profit between Sold and Still held, but Total profit would be the same.'],
      ['Why IG shows a different profit', <ol key="ig" className={styles.points}>
        <li>IG works out the profit in the stock’s own currency, then turns it into Australian dollars at today’s exchange rate. This app uses the dollars you paid at the time, so it includes what the exchange rate did.</li>
        <li>IG’s Positions screen covers only what you still hold. Profits and losses on stocks you’ve sold aren’t in it.</li>
        <li>What you paid can include fees, which IG’s average price leaves out.</li>
        <li>IG’s price can be newer, or from outside US trading hours.</li>
      </ol>],
      ['An example', <ProfitExample key="example" />],
      ['Check it against IG', 'Tap Cash, then IG check. It works out each stock IG’s way, so the average price and book cost should match IG’s to within a few cents. It also shows how much of the difference is the exchange rate and fees.'],
    ],
  },
  {
    title: 'Prices and watchlist',
    topics: [
      ['Price keys', 'Free keys from Finnhub and Twelve Data give live US prices and charts. Settings, Price keys shows how to get them.'],
      ['What $ means', 'A plain $ is always Australian dollars. Anything else is marked, such as US$ or C$. A price shows in the stock’s own currency, and so do its charts and alerts. What you hold, your gains and your totals are in Australian dollars, so they also move with the exchange rate.'],
      ['Graphs', 'Tap Graph on Home for your whole portfolio, or a stock for its own. Pinch to zoom and drag sideways to move. Show or hide chooses the extras, and Reset puts everything back. On days with no price, a stock counts at what you paid.'],
      ['Ticker display', 'Open a stock, coin or rate and tap Ticker display. Its live price and graph fill the screen, which stays on until you tap Minimise. Tap the screen to choose 1H, 4H, 1D or 1W. The buttons fade by themselves, and each ticker keeps its own choice. A stock’s 1H stays empty while its market is closed. Keeping the screen on needs iOS or iPadOS 18.4 or later, and uses more battery.'],
      ['Analyse a stock', 'Open a stock and tap Analyse for a full-screen chart with candlesticks, averages, Bollinger Bands and RSI. It also shows your holding’s value with each buy and sale, and compares stocks. Price alerts work only while the app is open.'],
      ['Before and after hours', 'These prices show separately and never count in your totals. Charts of those hours only hold prices the app saw while it was open.'],
      ['A price in amber', 'It’s old, or you typed it yourself. A missing price is left out of the total, never counted as zero.'],
      ['Coins, gold and exchange rates', 'A coin such as Bitcoin can be followed in US$, in Australian dollars ($), or both, as separate items. So can gold, priced by the ounce. Its 1D graph only holds prices the app saw while it was open. USD/AUD is what one US dollar costs in Australian dollars, and AUD/USD is the other way round.'],
      ['A US stock in Australian dollars', 'Type its ticker when you add to your watchlist, then pick the one marked “in $”. It’s worked out from the US price and today’s exchange rate, so its graph moves with the dollar as well as the stock. It’s only for watching: add trades to the stock itself.'],
      ['Your watchlist', 'Settings, Watchlist adds and removes items. To change the order, drag an item by its handle.'],
    ],
  },
  {
    title: 'Backups and devices',
    topics: [
      ['Google Drive', 'Settings, Google Drive. Sign in once, and the app backs up by itself soon after you change something. It keeps the newest 7, one for each day you made changes, plus any you make with Back up now. Stay in the app until that says “Backed up”. Everything is locked with your passphrase first, so Google can’t read it.'],
      ['Google Drive for other users', 'Coming soon. Until then Google refuses the sign-in for anyone not on its test list, and nothing is lost. Use file backups for now.'],
      ['Backing up to a file', 'Tap the cloud on Home, then Back up to a file. On the share sheet tap Save to Files and pick a folder, such as one in iCloud Drive. Then tell the app it saved. The file can be a few megabytes, because it holds your price history too.'],
      ['If you leave part way', 'Nothing is lost, and half a backup is never kept. A Google Drive backup starts again when you come back. For a file, tap Finish backup and say whether it saved.'],
      ['The backup light', 'Green: nothing has changed since your last backup. Yellow: something has changed. Red: a change has waited 3 days, and you’re reminded daily.'],
      ['Your passphrase', 'The app suggests four words, and you need them to restore. Your device may offer to save them as “Muz Portfolio”. Say yes, and Face ID or your fingerprint can fill them in, also on another device that shares your saved passwords. Keep a second copy, such as on paper.'],
      ['Forgotten passphrase', 'Nobody can recover it, and backups locked with it can’t be opened. Set a new one, then make a new backup.'],
      ['Old backup files', 'The app can’t delete files in iCloud Drive. Clear out old ones yourself.'],
      ['Restoring', 'Settings, Restore. Pick a backup from Google Drive, or a file, and type its passphrase if asked. You see what’s in it before anything is replaced, with a warning if it’s older than what’s here. Your chart options and price alerts come back too. Price keys aren’t in backups, so add those again. While Google Drive is connected, a restore changes every synced device.'],
      ['A second device', 'Connect both to the same Google Drive with the same passphrase. Changes reach the other device within about half a minute while both are open. Without Drive, back up on one and restore on the other.'],
      ['The sync words on Home', 'Synced means both match. Offline catches up by itself. Sign in means Google wants you to sign in again, so tap it. Update needed means another device has a newer version of the app, so update this one to keep syncing. To check means you changed the same thing on two devices, so tap it and pick the right one.'],
    ],
  },
];

/** Invented figures. `profitExample.test.ts` works them out again, so they can't drift from what the app does. */
function ProfitExample() {
  return (
    <>
      <p>With made-up numbers and no fees:</p>
      <ol className={styles.points}>
        <li>You buy 100 units at US$10 when US$1 costs $1.50. You pay $1,500, or $15 each.</li>
        <li>You sell 40 at US$12, at the same exchange rate, and get $720. They cost you $600.</li>
        <li>Now the price is still US$12, but US$1 is only $1.40. Your last 60 are worth $1,008. They cost you $900.</li>
      </ol>
      <table className={styles.example}>
        <thead><tr><th scope="col">Profit</th><th scope="col">This app</th><th scope="col">IG Positions</th></tr></thead>
        <tbody>
          <tr><th scope="row">Sold</th><td>+$120</td><td>Not shown</td></tr>
          <tr><th scope="row">Still held</th><td>+$108</td><td>+$168</td></tr>
          <tr><th scope="row">Total</th><td>+$228</td><td>Not shown</td></tr>
        </tbody>
      </table>
      <p>IG’s $168 is US$2 on each of 60 units, at today’s $1.40. The $60 gap is what you lost because the US dollar fell after you bought.</p>
    </>
  );
}

/** Read into this screen, because on a Home Screen the page itself would open with no way back. */
async function loadLicences(): Promise<string> {
  try {
    const file = await fetch(`${import.meta.env.BASE_URL}licences.txt`);
    if (file.ok) return await file.text();
  } catch {
    // Offline before the app was stored on the device.
  }
  return 'The licences couldn’t be loaded. Close this and open it again when you’re online.';
}

/** Moves the keyboard and screen reader along with the page. */
function jumpTo(target: HTMLElement | null | undefined): void {
  target?.scrollIntoView({ block: 'start' });
  target?.focus({ preventScroll: true });
}

export function HelpScreen() {
  const [licences, setLicences] = useState('Loading…');
  const top = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLElement>(null);
  const headings = useRef(new Map<string, HTMLElement>());
  return (
    <div ref={top} tabIndex={-1} className={styles.help}>
      <ScreenHeader title="Help" onBack={goBack} />
      <nav ref={menu} tabIndex={-1} aria-label="Help sections" className={styles.menu}>
        {SECTIONS.map(({ title }) => <button key={title} type="button" onClick={() => jumpTo(headings.current.get(title))}>{title}</button>)}
      </nav>
      {SECTIONS.map(({ title, topics }) => (
        <section key={title}>
          <h2 tabIndex={-1} ref={(heading) => { if (heading) headings.current.set(title, heading); }}>{title}</h2>
          <dl>
            {topics.map(([topic, text]) => <div key={topic}><dt>{topic}</dt><dd>{text}</dd></div>)}
          </dl>
        </section>
      ))}
      <footer style={{ padding: '0 16px 12px', fontSize: 16, color: 'var(--muted)' }}>
        {/* The chart library's licence asks for this notice and link. */}
        <p>TradingView Lightweight Charts™. Copyright © 2025 <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer">TradingView, Inc.</a></p>
        <details style={{ marginTop: 12 }} onToggle={(event) => event.currentTarget.open && void loadLicences().then(setLicences)}>
          <summary>Licences of the software inside this app</summary>
          <p style={{ marginTop: 8, overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>{licences}</p>
        </details>
        <p style={{ marginTop: 12 }}><OwnRiskLine /></p>
      </footer>
      <div className={styles.jumps}>
        <button type="button" onClick={() => jumpTo(menu.current)}>☰ Menu</button>
        <button type="button" onClick={() => jumpTo(top.current)}>↑ Top</button>
      </div>
    </div>
  );
}
