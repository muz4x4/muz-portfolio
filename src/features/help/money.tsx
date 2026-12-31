import { Illustrated } from './HelpPicture';
import type { HelpSection } from './types';

export const money: HelpSection = {
  title: 'Cash and money',
  topics: [
    ['Cash', (
      <Illustrated name="cash" label="The Cash screen, worked out from files">
        <p>Tap the Cash button on Home, which shows how much you have. Once you’ve loaded your broker’s Transactions file, cash works itself out from your files, plus any trades and payments you add.</p>
        <p>Without a file, type the balance. Then a trade changes it only if you tick Update cash too.</p>
      </Illustrated>
    )],
    ['Is my cash right?', 'Compare it with your broker’s own cash figure. If they differ, something is missing, so load newer files. Its colour shows how old the files are: green is under a week, yellow up to 30 days, and red older.'],
    ['Use my own figure', 'A box on Cash, off to start with. Tick it to type a figure that’s used in place of the one from your files. The app shows how far apart the two are, to the cent. Untick it to go back. Past balances always come from your files.'],
    ['Cash and shares', (
      <Illustrated name="cash-and-shares" label="The slider, set to raise cash, and the shares to sell for it">
        <p>Open it from Cash to work out which shares to sell for cash, or to buy with it. Slide left to sell and right to buy. For an exact amount, tap the figure, choose Sell or Buy and type it, or tap an arrow to move by $500. The amount is kept for next time, on your other devices too if you use Google Drive, and the shares are worked out again from prices then. The list shows each share, how many, its price, how much of your holding that is, and why. It doesn’t place trades, so make them with your broker.</p>
        <p>Every share starts with its even part, by how much of it you hold. Overbought shares and those in a long fall are sold more. Oversold ones and those in a long rise are bought more. A small amount uses three trades at most.</p>
      </Illustrated>
    )],
    ['Shares left to settle', 'After a big drop, a share isn’t put forward for selling for two trading days, and after a big rise it isn’t put forward for buying. Big means twice its usual daily move, and at least 3%. The app doesn’t know US public holidays, so one can make this a day short.'],
    ['Sell, hold or buy', 'Tap Set my cash rules on that screen, and say how much cash you like to keep and what you take out each month. The top then shows Sell big, Sell, Hold, Buy or Buy big, with the reason. It knows nothing of news or company results. Being overbought or oversold is a weak guide, so treat it as information, not advice.'],
    ['Bargain and Take profits', 'Tags beside a share. One shows when the price is at least 20% below your last sale, and the other when it’s at least 50% above what you paid on average. They compare it with your own trades, not with what it’s worth, and never decide which shares are listed.'],
    ['Money in and out', (
      <Illustrated name="money" label="Money in and out, adding up to what everything is worth">
        <p>Open it from Cash. It lists what you’ve put in, such as deposits, and what you’ve taken out, such as pension payments, with a total for each.</p>
        <p>What went in, less what came out, plus your profit and dividends, should equal what you have now.</p>
      </Illustrated>
    )],
    ['An unexplained amount', 'Any difference shows as unexplained. It usually means a payment, trade or dividend is missing, or the cash you typed is out of date. When cash is worked out from your files there’s nothing separate to check, so compare it with your broker’s figure.'],
  ],
};
