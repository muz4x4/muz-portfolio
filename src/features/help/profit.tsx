import { Amounts } from '../../ui';
import { Illustrated } from './HelpPicture';
import styles from './help.module.css';
import type { HelpSection } from './types';

export const profit: HelpSection = {
  title: 'Your profit figures',
  topics: [
    ['Total profit', <Illustrated key="total" name="profit-split" label="The Portfolio card on Home, opened to show each part of the profit and the total"><p>Tap the arrow on the Portfolio card on Home to see it, with the parts that add up to it. It’s what you’ve really made or lost in Australian dollars since the start: what your shares are worth now, less all you paid for them, plus all you got from sales, plus dividends, less other fees. Money you put in or take out never changes it.</p></Illustrated>],
    ['Sold', 'The profit already made on what you sold: what you got, less the average you had paid for those units.'],
    ['Still held', 'The profit so far on what you still own: its value now, less the average you paid. It moves with the price and the exchange rate, and becomes Sold when you sell.'],
    ['Dividends, other fees and interest', 'Each shows once you have one, from a broker’s file or typed by you. Other fees are those charged apart from a trade. Brokerage is already inside Sold and Still held, so it isn’t counted twice.'],
    ['Where they show', 'On Home, under the arrow beside Profit. They count from the start whatever range you choose, while the change under your total covers only that range. On ALL, the two are the same. For one stock, open it and tap Total profit under the graph. A stock in another currency also shows how much of Still held came from its price, and how much from the exchange rate and fees.'],
    ['The percentage', 'The change under your total, and beside each stock, is also shown as a percentage of the most money you had in shares at one time during that range. Money from a sale that you use to buy again is counted once, not twice. So on a share you bought and sold more than once, it can be more than the profit divided by everything you paid.'],
    ['A day you buy or sell', 'On 1D, what you already held counts from the previous close. What you bought or sold that day counts from the price you paid or got, brokerage included, so buying never shows as a gain by itself.'],
    ['What’s counted', 'The Australian dollar totals from your broker’s files or your own entries, so fees inside those totals count, and dividends, other fees and interest. Cash and your other assets don’t. A dividend counts in its share’s own profit when the app can match the name in your broker’s file. One you typed counts only in the total on Home.'],
    ['Average cost', 'Each buy blends into one average price, as IG does. A sale leaves the average alone. Matching sales to your oldest units first would move profit between Sold and Still held, but Total profit would be the same.'],
    ['Why IG shows a different profit', <ol key="ig" className={styles.points}>
      <li>IG works out the profit in the stock’s own currency, then turns it into Australian dollars at today’s exchange rate. This app uses the dollars you paid at the time, so it includes what the exchange rate did.</li>
      <li>IG’s Positions screen covers only what you still hold. Profits and losses on stocks you’ve sold aren’t in it.</li>
      <li>What you paid can include fees, which IG’s average price leaves out.</li>
      <li>IG’s price can be newer, or from outside US trading hours.</li>
    </ol>],
    ['An example', <ProfitExample key="example" />],
    ['Check it against IG', <Illustrated key="check" name="ig-check" label="IG check, with IG’s profit beside the real one"><p>Tap Cash, then IG check. It works out each stock IG’s way, so the average price and book cost should match IG’s to within a few cents. It also shows how much of the difference is the exchange rate and fees.</p></Illustrated>],
  ],
};

/** Invented figures. `profitExample.test.ts` works them out again, so they can't drift from what the app does. */
function ProfitExample() {
  return (
    <>
      <p>With made-up numbers and no fees:</p>
      <ol className={styles.points}>
        <li><Amounts>You buy 100 units at US$10 when US$1 costs $1.50. You pay $1,500, or $15 each.</Amounts></li>
        <li><Amounts>You sell 40 at US$12, at the same exchange rate, and get $720. They cost you $600.</Amounts></li>
        <li><Amounts>Now the price is still US$12, but US$1 is only $1.40. Your last 60 are worth $1,008. They cost you $900.</Amounts></li>
      </ol>
      <table className={styles.example}>
        <thead><tr><th scope="col">Profit</th><th scope="col">This app</th><th scope="col">IG Positions</th></tr></thead>
        <tbody>
          <tr><th scope="row">Sold</th><td>+$120</td><td>Not shown</td></tr>
          <tr><th scope="row">Still held</th><td>+$108</td><td>+$168</td></tr>
          <tr><th scope="row">Total</th><td>+$228</td><td>Not shown</td></tr>
        </tbody>
      </table>
      <p><Amounts>IG’s $168 is US$2 on each of 60 units, at today’s $1.40. The $60 gap is what you lost because the US dollar fell after you bought.</Amounts></p>
    </>
  );
}
