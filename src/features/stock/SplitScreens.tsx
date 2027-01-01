import { useState, type FormEvent } from 'react';
import {
  averagePaidIn, exchangeDate, leftOver, positionOf, readSplitEntry, recordDay, recordOf, splitsOf, saveSplit, splitId, type Instrument, type Portfolio, type SplitEntry, type SplitProblems, type SplitRecord, type SplitValues, type StockSplit,
} from '../../domain';
import { Actions, Amounts, Button, Card, Field, formatDate, formatMoney, formatMove, formatUnits, MainAction, MASK, Message, Note, Row, ScreenHeader, SectionTitle, Stack } from '../../ui';
import { describeSplit } from '../describeSplit';
import { useApp, useNow, usePortfolio, useStore, useWorkspace } from '../hooks';
import { go, goBack } from '../router';
import { showPrice } from '../showPrice';
import { tradePrice } from '../tradePrice';
import styles from './stock.module.css';
import { useSplitSuggestions } from './useSplitSuggestions';

/** Adds a split or a reverse split, showing what it does to the units before anything is saved. */
export function AddSplitScreen({ instrument }: { instrument: Instrument }) {
  const app = useApp();
  const { portfolio: store } = useWorkspace();
  const portfolio = usePortfolio();
  const today = exchangeDate(useNow(60_000));
  const suggestion = useSplitSuggestions().find((each) => each.instrument.id === instrument.id && !each.doubted);
  const [entry, setEntry] = useState<SplitEntry>({ newUnits: suggestion ? String(suggestion.newUnits) : '', oldUnits: suggestion ? String(suggestion.oldUnits) : '1', date: suggestion?.record ? recordDay(suggestion.record) : '' });
  const [problems, setProblems] = useState<SplitProblems>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const edit = (field: keyof SplitEntry) => (event: { target: { value: string } }) => {
    setEntry({ ...entry, [field]: event.target.value });
    setProblems({ ...problems, [field]: undefined });
    setRefusal(null);
  };

  const read = readSplitEntry(entry, today);
  const toSplit = (values: SplitValues, enteredAt: number): StockSplit => ({ ...values, id: splitId(instrument.id, values.date), instrumentId: instrument.id, enteredAt });
  const preview = read.ok ? saveSplit(portfolio, toSplit(read.values, 0)) : null;

  async function save(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (!read.ok) return setProblems(read.problems);
    const refused = await store.saveSplit(toSplit(read.values, Date.now()));
    if (refused) setRefusal(refused);
    else goBack();
  }

  return (
    <form onSubmit={(event) => void save(event)} noValidate>
      <ScreenHeader title="Share split" subtitle={`${instrument.symbol}, ${instrument.name}`} onBack={goBack} />
      <Stack>
        {suggestion?.record && (
          <Message tone="warning">
            Your trades show everything sold, then bought back in a different number of units for about the same money. That looks like how a broker records a {describeSplit(suggestion)}. If it was one, save it, and those trades count as the split and not as a sale.
          </Message>
        )}
        {suggestion?.after && (
          <Message tone="warning">
            Your trades up to {formatDate(suggestion.after)} were at very different prices from the ones on record now. That looks like a {describeSplit(suggestion)} since then. Check with your broker, then enter the date.
          </Message>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <Field label="New units" inputMode="decimal" value={entry.newUnits} onChange={edit('newUnits')} problem={problems.newUnits} />
          <Field label="For every old" inputMode="decimal" value={entry.oldUnits} onChange={edit('oldUnits')} problem={problems.oldUnits} />
        </div>
        <p className={styles.muted}>10 new for every 1 old is a split. 1 new for every 10 old is a reverse split.</p>
        <Field
          label="First day at the new price" type="date" value={entry.date} max={today} onChange={edit('date')} problem={problems.date}
          hint="The US date. Trades on this day count as after the split."
        />
      </Stack>
      <div style={{ height: 12 }} />
      {suggestion?.record && <RecordRows record={suggestion.record} instrument={instrument} />}
      {preview?.ok && <Effect instrument={instrument} before={portfolio} after={preview.portfolio} />}
      {(refusal ?? (preview && !preview.ok)) && <div style={{ padding: '0 12px' }}><Message tone="problem">{refusal ?? (preview && !preview.ok && preview.problem)}</Message></div>}
      <Note>Check the units against your broker. Some brokers record a split as a sale and a new buy. The app matches those to the split you add, now or when they load later, and counts them once.</Note>
      <MainAction>
        <Button look="plain" onClick={goBack}>Cancel</Button>
        <Button type="submit" disabled={preview !== null && !preview.ok}>Save split</Button>
      </MainAction>
      {suggestion && <Actions><Button look="link" onClick={() => { app.declineSplit(suggestion.key); goBack(); }}>It didn’t split, so stop asking</Button></Actions>}
    </form>
  );
}

/** The broker's sale and new buy, each opening on its own screen. */
function RecordRows({ record, instrument }: { record: SplitRecord; instrument: Instrument }) {
  const isHidden = useStore(useApp().areAmountsHidden);
  return [...record.sells, ...record.buys].map((trade) => (
    <Row
      key={trade.id} title={<Amounts>{`${trade.side === 'sell' ? 'Sold' : 'Bought'} ${isHidden ? MASK : formatUnits(trade.units)} at ${tradePrice(trade, instrument)}`}</Amounts>}
      detail={formatDate(trade.date)} end={formatMoney(trade.totalHome, { isHidden })} onClick={() => go({ screen: 'edit-trade', id: trade.id })}
    />
  ));
}

/** What changes, and what doesn't. */
function Effect({ instrument, before, after }: { instrument: Instrument; before: Portfolio; after: Portfolio }) {
  const isHidden = useStore(useApp().areAmountsHidden);
  const [was, now] = [positionOf(before, instrument.id), positionOf(after, instrument.id)];
  const units = (count: number) => (isHidden ? MASK : formatUnits(Number(count.toFixed(8))));
  const price = (position: typeof was) => {
    const average = averagePaidIn(instrument.currency, position);
    return average === null ? '–' : showPrice(instrument, average);
  };
  const part = Number((now.units % 1).toFixed(8));
  const hasNewPart = part > 0 && part < 1 && Number.isInteger(was.units);
  return (
    <>
      <Card isBrand>
        <dl className={`${styles.facts} ${styles.beforeAfter}`} style={{ margin: 0 }}>
          <div><dt>Units held</dt><dd>{units(was.units)} → {units(now.units)}</dd></div>
          <div><dt>Average price paid</dt><dd><Amounts>{`${price(was)} → ${price(now)}`}</Amounts></dd></div>
          {Math.abs(was.salesProfit - now.salesProfit) >= 0.5 && (
            <div><dt>Profit on sales</dt><dd><Amounts>{`${formatMove(was.salesProfit, { isHidden })} → ${formatMove(now.salesProfit, { isHidden })}`}</Amounts></dd></div>
          )}
        </dl>
      </Card>
      <Note>{Math.abs(was.costHome - now.costHome) < 0.5 ? 'What you paid in total stays the same.' : 'What you paid goes back to what your real buys cost. Your total profit stays the same.'}{hasNewPart && !isHidden && ` Brokers usually pay cash for part of a unit. If yours did, add a sale of ${formatUnits(part)} units on that day for the cash you got.`}</Note>
    </>
  );
}

/** One split that was added, to read or delete. */
export function SplitScreen({ split, instrument }: { split: StockSplit; instrument: Instrument | undefined }) {
  const app = useApp();
  const { portfolio: store } = useWorkspace();
  const doubt = useSplitSuggestions().find(({ doubted }) => doubted?.id === split.id);
  const portfolio = usePortfolio();
  const isHidden = useStore(app.areAmountsHidden);
  const own = portfolio.trades.filter(({ instrumentId }) => instrumentId === split.instrumentId);
  const record = recordOf(split, own, splitsOf(portfolio.splits, split.instrumentId));
  const rest = record && leftOver(split, record);
  const [isDeleting, setIsDeleting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function remove(): Promise<void> {
    const refused = await store.deleteSplit(split.id);
    if (refused) setProblem(refused);
    else goBack();
  }

  return (
    <>
      <ScreenHeader title="Share split" subtitle={instrument && `${instrument.symbol}, ${instrument.name}`} onBack={goBack} />
      {doubt && (
        <Stack>
          <Message tone="warning">Without this split, your trades fit the prices on record. With it, they don’t. Check with your broker. It may be the wrong size, the wrong way round, or never have happened.</Message>
        </Stack>
      )}
      <Row title={describeSplit(split)} detail={`First day at the new price: ${formatDate(split.date)}`} />
      <Note>Trades before that day are counted in the new units. The trades themselves stay as your broker gave them. If this is wrong, delete it and add it again.</Note>
      {record && instrument && (
        <>
          <SectionTitle title="How your broker recorded it" />
          <RecordRows record={record} instrument={instrument} />
          <Note>These count as the split, not as a real sale and buy.{rest && ` The difference between them, ${formatMoney(Math.abs(rest.totalHome), { decimals: 2, isHidden })}, counts as ${rest.side === 'sell' ? 'part of your profit on sales' : 'part of what you paid'}.`}</Note>
        </>
      )}
      {problem && <div style={{ padding: '0 12px' }}><Message tone="problem">{problem} Nothing was deleted.</Message></div>}
      <Actions>
        {isDeleting
          ? <Row title="Delete this split?" detail="Your units and prices go back to how they were." end={<Button look="danger" style={{ width: 'auto' }} onClick={() => void remove()}>Delete</Button>} />
          : <Button look="danger" onClick={() => setIsDeleting(true)}>Delete this split</Button>}
        {doubt && <Button look="link" onClick={() => app.declineSplit(doubt.key)}>It’s right, so stop asking</Button>}
      </Actions>
    </>
  );
}
