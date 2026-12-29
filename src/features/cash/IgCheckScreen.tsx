import { brokerCheck, type BrokerCheck, type BrokerLine } from '../../domain';
import { Amounts, Card, formatMoney, formatMove, formatUnits, MASK, Move, moveColour, Note, ScreenHeader, SectionTitle } from '../../ui';
import { currencySymbol } from '../currencySymbol';
import { useApp, useStore, useSummary, useWorkspace } from '../hooks';
import { goBack } from '../router';
import styles from './cash.module.css';

/** The holdings worked out IG's way, to set beside IG's own screen. The real profit is explained, not replaced. */
export function IgCheckScreen() {
  const { market } = useWorkspace();
  const isHidden = useStore(useApp().areAmountsHidden);
  const check = brokerCheck(useSummary('ALL').holdings, market.view);

  return (
    <>
      <ScreenHeader title="IG check" subtitle="Your stocks, worked out the way IG does" onBack={goBack} />
      <Totals check={check} isHidden={isHidden} />
      <Note>In the IG app, open Account for these totals, and Trades, Positions for each stock below.</Note>
      <SectionTitle title="Each stock" note="In its own currency" />
      {check.lines.length === 0 && <Note>You don’t hold any stocks yet.</Note>}
      {check.lines.map((line) => <Line key={line.instrument.id} line={line} isHidden={isHidden} />)}
      <Note>
        Units, average price and book cost should match IG, give or take a few cents. If one doesn’t, a trade is probably missing or typed wrongly.
        Value and P&amp;L move with the price, and this app uses the last price from US trading hours, while IG’s can be newer.
      </Note>
    </>
  );
}

function Totals({ check, isHidden }: { check: BrokerCheck; isHidden: boolean }) {
  const { bookCost, value, profit, realProfit, difference, leftOut } = check;
  const move = (amount: number) => <Move direction={moveColour(amount)}>{formatMove(amount, { decimals: 2, isHidden })}</Move>;
  return (
    <Card>
      <dl className={styles.igTotals}>
        <div><dt>Book cost</dt><dd>{formatMoney(bookCost, { decimals: 2, isHidden })}</dd></div>
        <div><dt>Positions</dt><dd>{formatMoney(value, { decimals: 2, isHidden })}</dd></div>
        <div className={styles.igSum}><dt>IG’s profit &amp; loss</dt><dd>{move(profit)}</dd></div>
        <div><dt>Exchange rate since you bought, and fees</dt><dd>{move(difference)}</dd></div>
        <div className={styles.igSum}><dt>Your real profit, still held</dt><dd>{move(realProfit)}</dd></div>
      </dl>
      <p className={styles.igWhy}>
        IG turns your cost into Australian dollars at today’s exchange rate. Your real profit uses the dollars you paid at the time.
        {leftOut.length > 0 && ` Left out of these totals, because the price now or the price paid isn’t known in its own currency: ${leftOut.join(', ')}.`}
      </p>
    </Card>
  );
}

function Line({ line, isHidden }: { line: BrokerLine; isHidden: boolean }) {
  const { instrument, units, average, bookCost, value, profit } = line;
  const money = (amount: number | null) => (amount === null ? '–' : formatMoney(amount, { symbol: '$', decimals: 2, isHidden }));
  return (
    <section className={styles.igLine}>
      <header><b>{instrument.symbol}</b><span>{instrument.name}</span><b>{isHidden ? MASK : formatUnits(units)}</b></header>
      <dl>
        <div><dt>Avg price, <Amounts>{currencySymbol(instrument.currency)}</Amounts></dt><dd>{average === null ? '–' : formatMoney(average, { symbol: '', decimals: 4 })}</dd></div>
        <div><dt>Book cost</dt><dd>{money(bookCost)}</dd></div>
        <div><dt>Value</dt><dd>{money(value)}</dd></div>
        <div><dt>P&amp;L</dt><dd>{profit === null ? '–' : <Move direction={moveColour(profit)}>{formatMove(profit, { decimals: 2, isHidden })}</Move>}</dd></div>
      </dl>
    </section>
  );
}
