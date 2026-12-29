import styles from './guides.module.css';
import download from './pictures/yahoo-download.png';
import myPortfolios from './pictures/yahoo-my-portfolios.png';
import portfolios from './pictures/yahoo-portfolios.png';
import { MenuPath, SitePicture } from './SitePicture';

export function YahooGuide() {
  return (
    <>
      <p className={styles.lead}>If your broker gives you files, use those as your record. A Yahoo file chosen along with them only helps find tickers.</p>
      <MenuPath steps={['Finance', 'My Portfolios', 'Portfolios', 'Your portfolio', 'Download']} />
      <ol className={styles.steps}>
        <li>On a computer or iPad, open <strong>au.finance.yahoo.com</strong> in a browser and sign in. The Yahoo app can’t do this.</li>
        <li>
          Tap <strong>Finance</strong> at the top, then <strong>My Portfolios</strong> in the menu below it.
          <SitePicture src={myPortfolios} size={[900, 59]} label="Yahoo Finance’s menu, with My Portfolios ringed" rings={[{ left: 22.8, top: 8, width: 17.6, height: 84 }]} />
        </li>
        <li>
          Tap <strong>Portfolios</strong>, not Watchlists. Then tap the portfolio you want.
          <SitePicture src={portfolios} size={[582, 93]} label="Watchlists and Portfolios, with Portfolios ringed" rings={[{ left: 51, top: 5, width: 46, height: 90 }]} />
        </li>
        <li>
          Tap <strong>Download</strong>. You get a file called portfolio.csv.
          <SitePicture src={download} size={[557, 90]} label="The Download button, ringed, beside New portfolio" rings={[{ left: 1.6, top: 6, width: 43, height: 88 }]} />
        </li>
        <li>In this app tap the gear at the top of Home, then <strong>Load files</strong>. Choose the file and tap <strong>Process</strong>. Check what it found, then save.</li>
      </ol>
      <p className={styles.lead}>Two things to check afterwards:</p>
      <ul className={styles.steps}>
        <li>Yahoo gives prices in each stock’s own currency and no totals in Australian dollars. The app works those out from that day’s exchange rate, so totals can differ a little from what you paid.</li>
        <li>Yahoo’s cash lines are often incomplete, so they’re left out unless you tick them. Add your money in and out yourself.</li>
      </ul>
    </>
  );
}
