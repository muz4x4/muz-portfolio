import { Icon } from '../../ui';
import styles from './guides.module.css';
import account from './pictures/ig-account.png';
import dates from './pictures/ig-dates.png';
import download from './pictures/ig-download.png';
import liveAccounts from './pictures/ig-live-accounts.png';
import menu from './pictures/ig-menu.png';
import tabs from './pictures/ig-tabs.png';
import { MenuPath, SitePicture } from './SitePicture';

/** How to download a full history from the IG website and load it here. */
export function IgGuide() {
  return (
    <>
      <p className={styles.lead}>
        This is for your first load. To catch up later, tap <strong>Update from IG</strong> on Load files. It gives the dates, and you need only Transactions and Trade history. In between, the daily statements IG emails will do.
      </p>
      <MenuPath steps={['My IG', 'Live accounts', 'Share trading', 'History']} />
      <ol className={styles.steps}>
        <li>On a computer or iPad, open the IG website in a browser, not the IG app, and sign in to My IG. If an iPad shows the phone layout, ask the browser for the desktop site.</li>
        <li>
          Open <strong>Live accounts</strong>, along the top.
          <SitePicture src={liveAccounts} size={[900, 54]} label="IG’s top menu, with Live accounts ringed" rings={[{ left: 26.3, top: 4, width: 20, height: 92 }]} />
        </li>
        <li>
          Under “You are viewing”, choose your <strong>share trading</strong> account.
          <SitePicture src={account} size={[568, 151]} label="The account box, set to Share trading" rings={[{ left: 3.8, top: 49, width: 92.6, height: 48 }]} />
        </li>
        <li>
          In the menu below it, tap <strong>History</strong>.
          <SitePicture src={menu} size={[568, 546]} label="IG’s side menu, with History ringed" rings={[{ left: 3.8, top: 63.3, width: 92.6, height: 10.2 }]} />
        </li>
        <li>
          On the Transactions tab, set <strong>Date</strong> to a custom range, from before you opened the account until today. Leave Type on All. Then tap <strong>Show History</strong>.
          <SitePicture
            src={dates} size={[900, 245]} label="The Transactions tab. The Date box is ringed first and the Show History button second"
            rings={[{ left: 1.2, top: 42, width: 47.4, height: 24 }, { left: 1.2, top: 74.5, width: 22.8, height: 21 }]}
          />
        </li>
        <li>
          Just above the list, tap <strong>Download CSV</strong>. Don’t choose PDF here. The only PDFs the app reads are the daily statements IG emails.
          <SitePicture src={download} size={[416, 70]} label="Download CSV is ringed. Download PDF is not" rings={[{ left: 2, top: 14, width: 46, height: 74 }]} />
        </li>
        <li>
          Do the same on the <strong>Trade history</strong> tab, then on <strong>Past activity</strong>. Set the dates again each time.
          <SitePicture src={tabs} size={[693, 65]} label="The three tabs, with Past activity and Trade history ringed" rings={[{ left: 66.2, top: 6, width: 28.8, height: 86 }, { left: 35.4, top: 6, width: 26.4, height: 86 }]} />
          You’ll have three files:
          <FileNames />
          Your own file names hold your account number, so keep them private.
        </li>
        <li>In this app tap the gear at the top of Home, then <strong>Load files</strong>. Choose all the files at once and tap <strong>Process</strong>. Check what it found, then save.</li>
      </ol>
    </>
  );
}

const FILES: { name: string; use: string; isNeeded: boolean }[] = [
  { name: 'TransactionHistory', use: 'Money in and out, and dividends', isNeeded: true },
  { name: 'TradeHistory', use: 'Every buy and sale', isNeeded: true },
  { name: 'ActivityHistory', use: 'Only helps find tickers, the first time', isNeeded: false },
];

function FileNames() {
  return (
    <ul className={styles.files}>
      {FILES.map(({ name, use, isNeeded }) => (
        <li key={name}>
          <Icon name="file" size={26} />
          <span><strong>{name}-ACCOUNT-DATES.csv</strong><small>{use}</small></span>
          <em data-needed={isNeeded}>{isNeeded ? 'Needed' : 'Helpful'}</em>
        </li>
      ))}
    </ul>
  );
}
