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
      ['Where your data is', 'Only on this device, unless you connect Google Drive, which holds a locked copy. Clearing browser data or losing the device loses it, unless you have a backup.'],
      ['Offline', 'The app opens with the last known prices and every change is saved on this device. Prices and any sync catch up when you’re back online.'],
      ['Updating', 'New versions download by themselves, and the app switches by itself when you open it, come back to it, or haven’t touched it for 10 seconds. It waits if you’re in the middle of something. When the version on Home turns blue, you can tap it to switch at once.'],
    ],
  },
  {
    title: 'Loading files',
    topics: [
      ['From IG or Yahoo', <>Download your history from their website, then tap Trade, Load files. Choose all the files at once, tap Process, check what it found, and save.<div className={styles.guides}><DataGuides /></div></>],
      ['Keeping up to date', <KeepUpToDate key="routine" />],
      ['If a statement won’t paste', 'Some phones and tablets don’t let a web app take a pasted file. In Mail, press and hold the attachment, save it to Files, then tap Choose files.'],
      ['Loading again later', 'Load any file or statement again, in any order. Trades you already have are skipped, and only new ones are added.'],
      ['When a file and a typed trade differ', 'The file has the final word and replaces what you typed. If the app isn’t sure they’re the same trade, it asks you.'],
    ],
  },
  {
    title: 'Stocks and trades',
    topics: [
      ['Adding by hand', 'Tap Trade. Choose Already hold for something you owned before using this app, and Buy or Sell for new trades. Use the A$ total from your broker.'],
      ['Gains over time', 'A holding added with Already hold counts from the day you choose, because the app can’t know what it did before. To see further back, load your broker’s files or add the real buys with their dates.'],
      ['Undo and redo', 'After a change, Undo and Redo appear beside the tabs. They last until you close the app, and don’t cover a restore.'],
      ['A share split', 'Units don’t change by themselves. Edit the trades to the new number of units and keep the totals.'],
    ],
  },
  {
    title: 'Cash and money',
    topics: [
      ['Cash', 'Tap Cash and type the new balance. A trade changes it only if you tick Update cash too.'],
      ['Is my cash right?', 'Once you’ve loaded files, Cash shows how far your balance is from them, to the cent. Green means the files are under a week old, yellow up to 30 days, and red older.'],
      ['Sold, still held and total profit', 'Once you’ve sold something, Home shows all three, counted from the start whatever range you choose. Selling takes the average price you paid as its cost.'],
      ['IG check', 'Open it from Cash to compare each stock with IG’s own screen. IG’s A$ profit differs from yours, because it uses today’s exchange rate for what you paid.'],
      ['Money in and out', 'Open it from Cash. It lists what you’ve put in, such as deposits, and what you’ve taken out, such as pension payments, with a total for each. Beside them is the profit or loss on your investments.'],
      ['An unexplained amount', 'What went in, less what came out, plus profit should equal what you have now. Any difference shows as unexplained. It usually means a payment, trade or dividend is missing, or your cash balance is out of date.'],
    ],
  },
  {
    title: 'Prices and watchlist',
    topics: [
      ['Price keys', 'Free keys from Finnhub and Twelve Data give live US prices and charts. Settings, Price keys shows how to get them.'],
      ['US$ and A$', 'A price shows in the stock’s own currency, such as US$, and so do its charts and alerts. What you hold, your gains and your totals are in A$, so they also move with the exchange rate.'],
      ['Graphs', 'Tap Graph on Home for your whole portfolio, or a stock for its own. Pinch to zoom and drag sideways to move. Show or hide chooses the extras, and Reset puts everything back. On days with no price, a stock counts at what you paid.'],
      ['Analyse a stock', 'Open a stock and tap Analyse for a full-screen chart with candlesticks, averages, Bollinger Bands and RSI. It also shows your holding’s value with each buy and sale, and compares stocks. Price alerts work only while the app is open.'],
      ['Before and after hours', 'These prices show separately and never count in your totals. Charts of those hours only hold prices the app saw while it was open.'],
      ['A price in amber', 'It’s old, or you typed it yourself. A missing price is left out of the total, never counted as zero.'],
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
      ['The sync words on Home', 'Synced means both match. Offline catches up by itself. Sign in means Google wants you to sign in again, so tap it. To check means you changed the same thing on two devices, so tap it and pick the right one.'],
    ],
  },
];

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
