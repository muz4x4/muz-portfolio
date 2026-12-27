import { type ReactNode, useState } from 'react';
import { ScreenHeader } from '../../ui';
import { goBack } from '../router';

/** One page of basics. Change it only when one of these facts changes (see CLAUDE.md, section 8). */
const TOPICS: [title: string, text: ReactNode][] = [
  ['What it does', 'Watches your stocks and cash in Australian dollars. It never trades. Prices can be wrong or late, and nothing here is financial advice.'],
  ['What’s left out', 'Tax, dividends, fees and debts.'],
  ['Where your data is', 'Only on this device. Clearing browser data or losing the device loses it, unless you have a backup.'],
  ['Backing up', 'Tap the cloud on Home, then Back up to a file. On the share sheet tap Save to Files and pick a folder, such as one in iCloud Drive. Then tell the app it saved.'],
  ['The backup light', 'Green: nothing has changed since your last backup. Yellow: something has changed. Red: a change has waited 3 days, and you’re reminded daily.'],
  ['Forgotten passphrase', 'Nobody can recover it, and backups locked with it can’t be opened. Set a new one, then make a new backup.'],
  ['Old backup files', 'The app can’t delete files in iCloud Drive. Clear out old ones yourself.'],
  ['Restoring', 'Settings, Restore. Pick the file and type its passphrase. You see what’s in it before anything is replaced, with a warning if it’s older than what’s here. Price keys aren’t in backups, so add those again.'],
  ['Adding stocks and trades', 'Tap Trade. Choose Already hold for something you owned before using this app, and Buy or Sell for new trades. Use the A$ total from your broker.'],
  ['Gains over time', 'A holding added with Already hold counts from the day you choose, because the app can’t know what it did before. To see further back, add the real buys with their dates.'],
  ['Undo and redo', 'After a change, Undo and Redo appear beside the tabs. They last until you close the app, and don’t cover a restore.'],
  ['A share split', 'Units don’t change by themselves. Edit the trades to the new number of units and keep the totals.'],
  ['Cash', 'Tap Cash and type the new balance. A trade changes it only if you tick Update cash too.'],
  ['Price keys', 'Free keys from Finnhub and Twelve Data give live US prices and charts. Settings, Price keys shows how to get them.'],
  ['Before and after hours', 'These prices show separately and never count in your totals. Charts of those hours only hold prices the app saw while it was open.'],
  ['A price in amber', 'It’s old, or you typed it yourself. A missing price is left out of the total, never counted as zero.'],
  ['Offline', 'The app opens with the last known prices and every change is saved on this device. Nothing waits to be sent. Prices catch up when you’re back online.'],
  ['A second device', 'Back up on one and restore on the other, which replaces what’s there. They don’t sync by themselves yet, so change things on one device at a time.'],
  ['Updating', 'New versions download by themselves. When the version on Home turns blue, tap it to switch.'],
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

export function HelpScreen() {
  const [licences, setLicences] = useState('Loading…');
  return (
    <>
      <ScreenHeader title="Help" onBack={goBack} />
      <dl style={{ margin: 0, padding: '0 16px', lineHeight: 1.45 }}>
        {TOPICS.map(([title, text]) => (
          <div key={title} style={{ marginBottom: 14 }}>
            <dt style={{ fontWeight: 700, fontSize: 17 }}>{title}</dt>
            <dd style={{ margin: 0, color: '#d0d3dc' }}>{text}</dd>
          </div>
        ))}
      </dl>
      <footer style={{ padding: '0 16px 24px', fontSize: 16, color: 'var(--muted)' }}>
        {/* The chart library's licence asks for this notice and link. */}
        <p>TradingView Lightweight Charts™. Copyright © 2025 <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer">TradingView, Inc.</a></p>
        <details style={{ marginTop: 12 }} onToggle={(event) => event.currentTarget.open && void loadLicences().then(setLicences)}>
          <summary>Licences of the software inside this app</summary>
          <p style={{ marginTop: 8, overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>{licences}</p>
        </details>
        <p style={{ marginTop: 12 }}><a href="https://muz4x4.github.io/muz-apps/terms.html" target="_blank" rel="noopener noreferrer">Terms of use</a></p>
      </footer>
    </>
  );
}
