import { useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { concentration, convertSeries, currencySplit, howLongItLasts, movingTogether, summarise, usualMonthlyOut, withdrawalRate, worstFall, HOME_CURRENCY } from '../../domain';
import { Actions, Amounts, Button, formatDate, formatMoney, formatWeekdayTime, Note, ScreenHeader } from '../../ui';
import { useApp, useNow, usePortfolio, useStore, useToday, useWorkspace } from '../hooks';
import { go, goBack } from '../router';
import styles from './insights.module.css';
import { InsightsTabs } from './InsightsTabs';
import { lengthOf, named, pricesUsed } from './riskText';

/** What the withdrawal rises by each year, in %. The Reserve Bank aims for 2 to 3. */
const PRICES = 3;
/** Kept low on purpose. Shares have done better over long times, but not over every one. */
const GROWTH = 5;
const HALF = 50;
const FUTURES = [
  { name: `Shares grow ${GROWTH}% a year`, growth: GROWTH, fall: 0 },
  { name: 'Shares never grow', growth: 0, fall: 0 },
  { name: `Shares halve now, then grow ${GROWTH}% a year`, growth: GROWTH, fall: HALF },
  { name: 'Shares halve now and never grow', growth: 0, fall: HALF },
];

/** How much rests on a few things, and how long the money lasts. Fixed sums on what is already on the device, so it works offline and needs no assistant. */
export function RiskScreen() {
  const { stocksValue, cash, total, missingPrices, spread, together, fall, currencies, prices } = useRisk();

  return (
    <>
      <ScreenHeader title="Insights" subtitle={prices.newest === null ? 'Your whole portfolio' : `Prices as of ${formatWeekdayTime(prices.newest)}`} onBack={goBack} />
      <InsightsTabs shown="risk" />
      {!spread ? <Note>You need shares with a price first.</Note> : (
        <article className={styles.page}>
          {missingPrices > 0 && <p className={styles.quiet}>{missingPrices} of your shares {missingPrices === 1 ? 'has' : 'have'} no price now, so {missingPrices === 1 ? 'it isn’t' : 'they aren’t'} counted here.</p>}
          {prices.older.length > 0 && <p className={styles.quiet}>The {prices.older.length === 1 ? 'price' : 'prices'} of {named(prices.older)} {prices.older.length === 1 ? 'is' : 'are'} older than that.</p>}
          <Lasting shares={stocksValue} cash={cash} total={total} />
          <section>
            <h2>Biggest holdings</h2>
            <p>{spread.holdings[0]?.symbol} is {percent(spread.largest)} of your shares.{spread.holdings.length > 3 && ` Your largest three are ${percent(spread.largestThree)}.`} It takes {spread.makingHalf} of your {spread.holdings.length} to make half.</p>
            <ul className={styles.bars}>
              {spread.holdings.map(({ symbol, percent: part }) => <li key={symbol}><span>{symbol}</span><i style={{ width: `${(part / spread.largest) * 100}%` }} /><span>{percent(part)}</span></li>)}
            </ul>
          </section>
          <section>
            <h2>What falls together</h2>
            {together
              ? <p>{together.symbols.length === 0 ? 'No two of your shares moved together over the past year.' : `${named(together.symbols)} mostly rose and fell in the same weeks over the past year. Together they are ${percent(together.percent)} of your shares, so count them as one big holding.`}</p>
              : <p>This needs six months of prices for at least two shares.</p>}
            {fall?.fall && <p>If you’d held today’s shares for the past year, their biggest fall would have been <strong>{percent(fall.fall.percent)}</strong>, from {formatDate(fall.fall.from)} to {formatDate(fall.fall.to)}. The next one can be bigger.</p>}
            <LeftOut symbols={[...new Set([...(together?.tooShort ?? []), ...(fall?.tooShort ?? [])])]} />
          </section>
          {currencies && <Currencies split={currencies} />}
          <footer className={styles.quiet}>
            <p>Worked out on this device when you open it, and again each minute while it’s open.</p>
            <p>Fixed sums on what this device knows, not a forecast and not financial advice.</p>
          </footer>
        </article>
      )}
    </>
  );
}

function Lasting({ shares, cash, total }: { shares: number; cash: number | null; total: number }) {
  const isHidden = useStore(useApp().areAmountsHidden);
  const { cashGoals } = useStore(useWorkspace().choices);
  const { movements } = usePortfolio();
  const today = useToday();
  const recorded = usualMonthlyOut(movements, today);
  const monthly = cashGoals?.monthlyOut ?? recorded ?? 0;
  const change = <Actions><Button look="link" onClick={() => go({ screen: 'cash-and-shares' })}>Change what I take out</Button></Actions>;
  if (monthly === 0) return <section><h2>How long it lasts</h2><p>Say what you take out each month, in your cash rules, and this shows how long your money lasts.</p>{change}</section>;

  const lasting = FUTURES.map(({ name, growth, fall }) => ({ name, ...howLongItLasts({ shares, cash, monthly, growth, prices: PRICES, fall }) }));
  const cashMonths = lasting[0]?.cashMonths ?? null;
  return (
    <section>
      <h2>How long it lasts</h2>
      <p>
        <Amounts>{`Taking out ${formatMoney(monthly, { isHidden })} a month`}</Amounts> is {percent(withdrawalRate(total, monthly) ?? 0)} of your shares and cash a year.
        {!cashGoals && ' That’s the average of your last three months.'}
      </p>
      <dl className={styles.futures}>{lasting.map(({ name, months }) => <div key={name}><dt>{name}</dt><dd>{lengthOf(months)}</dd></div>)}</dl>
      {cashMonths !== null && <p>{cashMonths === 0 ? 'Your cash doesn’t cover one month, so you’d be selling shares now.' : `Your cash alone pays for ${lengthOf(cashMonths)}. After that you’d be selling shares, whatever their price.`}</p>}
      <p className={styles.quiet}>What you take out rises {PRICES}% a year with the cost of living. Cash earns nothing here. Real years are never this even, and bad ones early on hurt most.</p>
      {change}
    </section>
  );
}

function Currencies({ split }: { split: NonNullable<ReturnType<typeof currencySplit>> }) {
  const isHidden = useStore(useApp().areAmountsHidden);
  const [first] = split.others;
  if (!first) return null;
  const isDollars = split.others.length === 1 && first.currency === 'USD';
  return (
    <section>
      <h2>{isDollars ? 'US dollars' : 'Other currencies'}</h2>
      <p>
        {percent(split.percent)} of your shares and cash is priced in {isDollars ? 'US dollars' : named(split.others.map(({ currency }) => currency))}.{' '}
        <Amounts>{`If the Australian dollar rose 10% and nothing else changed, you’d have ${formatMoney(-split.changeIfHomeRises, { isHidden })} less.`}</Amounts> If it fell, you’d gain. In a crash it has often fallen, which softens the blow.
      </p>
    </section>
  );
}

const LeftOut = ({ symbols }: { symbols: readonly string[] }): ReactNode => symbols.length > 0 && <p className={styles.quiet}>Not all of this counts {named(symbols)}, because {symbols.length === 1 ? 'its' : 'their'} prices don’t go back far enough.</p>;

const percent = (value: number) => `${value < 10 ? value.toFixed(1) : Math.round(value)}%`;

/** How often the figures move. Comparing a year of prices with every trade would be slow, and nobody could read it. */
const EVERY = 60_000;

/** Done once a minute, or when the holdings, a download or a first price arrives. */
function useRisk() {
  const portfolio = usePortfolio();
  const { market } = useWorkspace();
  const today = useToday();
  const minute = useNow(EVERY);
  const history = useSyncExternalStore(market.history.subscribeAll, market.history.version);
  const known = useSyncExternalStore(market.quotes.subscribeAll, () => market.quotes.entries().length);
  const rates = useSyncExternalStore(market.rates.latest.subscribeAll, () => market.rates.latest.entries().length);
  return useMemo(() => {
    const { view } = market;
    const { holdings, cash, stocksValue, total, missingPrices } = summarise(portfolio, view, '1D', today);
    const held = holdings.flatMap(({ instrument: { id, symbol, currency }, value, position: { units } }) => (value === null ? [] : [{ symbol, currency, units, value, closes: view.historyOf(id)?.closes ?? [] }]));
    const atHome = held.map((holding) => ({ ...holding, closes: convertSeries(holding, HOME_CURRENCY, (date) => view.rateOn(holding.currency, date)).closes }));
    const used = holdings.flatMap(({ instrument: { id, symbol, kind }, value }) => {
      const quote = view.quoteOf(id);
      return value === null || !quote ? [] : [{ symbol, kind, quote }];
    });
    return {
      prices: pricesUsed(used, minute),
      cash, stocksValue, total, missingPrices,
      spread: concentration(held), currencies: currencySplit(held, cash), together: movingTogether(held, today), fall: worstFall(atHome, today),
    };
    // The last four stand for what is read through `view`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [portfolio, market, today, minute, history, known, rates]);
}
