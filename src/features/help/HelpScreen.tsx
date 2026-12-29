import { useRef, useState } from 'react';
import { Amounts, ScreenHeader } from '../../ui';
import { OwnRiskLine } from '../OwnRiskLine';
import { goBack } from '../router';
import { assets } from './assets';
import { backups } from './backups';
import styles from './help.module.css';
import { loading } from './loading';
import { money } from './money';
import { graphs, prices } from './prices';
import { privacy, problems } from './privacy';
import { profit } from './profit';
import { benefits, features, findingYourWay, gettingStarted } from './start';
import { stocks } from './stocks';

/** Everything the app does, on one page. Say only what this version really does (see CLAUDE.md, section 8). */
const SECTIONS = [benefits, features, gettingStarted, findingYourWay, loading, stocks, assets, money, profit, prices, graphs, backups, privacy, problems];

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
      <p className={styles.intro}>Muz Portfolio watches your stocks, cash and other assets in Australian dollars. The pictures use made-up companies.</p>
      <nav ref={menu} tabIndex={-1} aria-label="Help sections" className={styles.menu}>
        {SECTIONS.map(({ title }) => <button key={title} type="button" onClick={() => jumpTo(headings.current.get(title))}>{title}</button>)}
      </nav>
      {SECTIONS.map(({ title, lead, topics }) => (
        <section key={title}>
          <h2 tabIndex={-1} ref={(heading) => { if (heading) headings.current.set(title, heading); }}>{title}</h2>
          {lead && <div className={styles.lead}>{lead}</div>}
          <dl>
            {topics.map(([topic, text]) => <div key={topic}><dt>{topic}</dt><dd><Amounts>{text}</Amounts></dd></div>)}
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
