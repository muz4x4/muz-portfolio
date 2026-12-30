import { cashNow, checkCash, isCashWorkedOut, type CashNow } from '../../domain';
import { Card, formatCash, Row, ScreenHeader } from '../../ui';
import { describeSince } from '../describeSince';
import { useApp, useMoneySummary, useNow, usePortfolio, useStore, useToday } from '../hooks';
import { describeBalance } from '../money/movementText';
import { go, goBack } from '../router';
import { CashCheckCard } from './CashCheckCard';
import { CashOverride, TypedCash } from './CashForm';
import { PastBalances } from './PastBalances';

const TITLES: Record<CashNow['source'], string> = { records: 'Worked out from your files', override: 'Your own figure', typed: 'In your portfolio now' };

/** The cash now, how it compares with the broker's files, and its past balances. */
export function CashScreen() {
  const portfolio = usePortfolio();
  const isHidden = useStore(useApp().areAmountsHidden);
  const now = useNow(60_000);
  const money = describeBalance(useMoneySummary(), isHidden);
  const cash = cashNow(portfolio);
  const check = checkCash(portfolio, useToday());
  /** From records typed by hand. Shown only until a balance is entered. Below zero, it can't be right. */
  const suggested = !cash && check && check.workedOut >= 0 ? check.workedOut : null;

  return (
    <>
      <ScreenHeader title="Cash" onBack={goBack} />
      <Card isBrand>
        <div style={{ color: 'var(--on-brand)', fontWeight: 600 }}>{suggested !== null ? 'Worked out from your records' : TITLES[cash?.source ?? 'typed']}</div>
        <div style={{ font: '700 44px/1.1 var(--heading)' }}>{cash || suggested !== null ? formatCash(cash?.balance ?? suggested ?? 0, { isHidden }) : 'Not set'}</div>
        {cash?.enteredAt != null && <div>{describeSince('Set', cash.enteredAt, now)}</div>}
        {cash?.source === 'records' && <div>Counts any trades and payments you’ve added since</div>}
        {suggested !== null && <div>Not set yet</div>}
      </Card>
      {check && <><div style={{ height: 10 }} /><CashCheckCard check={check} isInUse={cash?.source === 'records'} /></>}
      {isCashWorkedOut(portfolio) && <CashOverride isOn={cash?.source === 'override'} />}
      {portfolio.trades.length > 0 && <Row icon="sliders" title="Cash and shares" detail="Which shares to sell for cash, or buy with it" onClick={() => go({ screen: 'cash-and-shares' })} />}
      <Row icon="graph" title="Cash over time" detail="A graph of any period" onClick={() => go({ screen: 'graph', id: 'cash' })} />
      <Row icon="list" title="Money in and out" detail={money ?? 'What went in, what came out and what you made'} onClick={() => go({ screen: 'money' })} />
      {portfolio.trades.length > 0 && <Row icon="tick" title="IG check" detail="Your stocks as IG shows them, to compare" onClick={() => go({ screen: 'ig-check' })} />}
      {!isCashWorkedOut(portfolio) && <TypedCash />}
      <PastBalances />
    </>
  );
}
