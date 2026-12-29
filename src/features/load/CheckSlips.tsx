import { useEffect, useRef, useState } from 'react';
import { readTradeEntry, type EntryProblems, type TradeEntry } from '../../domain';
import { tradeFromSlip, type FileTrade, type SlipPicture } from '../../services';
import { Actions, Amounts, Button, Card, Field, formatCash, formatDate, MainAction, Message, SectionTitle, Segments, Stack } from '../../ui';
import { useToday } from '../hooks';
import { RateCheck } from '../trade/RateCheck';
import styles from './load.module.css';

type Read = Extract<SlipPicture, { picture: string }>;

/**
 * One screenshot at a time, beside what was read from it, because a misread digit can't always be caught.
 * The pictures are only ever held in memory.
 */
export function CheckSlips({ pictures, onDone }: { pictures: readonly SlipPicture[]; onDone(trades: FileTrade[] | null): void }) {
  const read = pictures.filter((picture): picture is Read => 'picture' in picture);
  const unread = pictures.flatMap((picture) => ('problem' in picture ? [picture] : []));
  const [approved, setApproved] = useState<FileTrade[]>([]);
  const [place, setPlace] = useState(0);
  const current = read[place];

  function next(trade: FileTrade | null): void {
    const trades = trade ? [...approved, trade] : approved;
    setApproved(trades);
    if (place + 1 < read.length) setPlace(place + 1);
    else onDone(trades);
  }

  return (
    <>
      {place === 0 && unread.length > 0 && (
        <Stack>{unread.map(({ fileName, problem }) => <Message key={fileName} tone="warning"><strong>{fileName} won’t be loaded.</strong> {problem}</Message>)}</Stack>
      )}
      {current
        ? <CheckSlip key={place} read={current} note={read.length > 1 ? `${place + 1} of ${read.length}` : ''} onNext={next} onCancel={() => onDone(null)} />
        : <Actions><Button onClick={() => onDone([])}>Carry on without {unread.length === 1 ? 'it' : 'them'}</Button><Button look="link" onClick={() => onDone(null)}>Cancel</Button></Actions>}
    </>
  );
}

/** What was read can still be something that isn't a number, which is shown as it is. */
const showTotal = (text: string) => (text !== '' && Number.isFinite(Number(text)) ? formatCash(Number(text)) : text);

function CheckSlip({ read: { slip, picture }, note, onNext, onCancel }: { read: Read; note: string; onNext(trade: FileTrade | null): void; onCancel(): void }) {
  const today = useToday();
  const top = useRef<HTMLDivElement>(null);
  const [stock, setStock] = useState(slip.stock);
  const [entry, setEntry] = useState(slip.entry);
  const [isFixing, setIsFixing] = useState(slip.doubts.length > 0);
  const [problems, setProblems] = useState<EntryProblems>({});
  const edit = (field: keyof TradeEntry) => (event: { target: { value: string } }) => {
    setEntry({ ...entry, [field]: event.target.value });
    setProblems({ ...problems, [field]: undefined });
  };

  // In braces, because newer browsers return a promise here, which React would take for a clean-up.
  useEffect(() => { top.current?.scrollIntoView(); }, []);

  function approve(): void {
    const result = readTradeEntry(entry, { today, needsPrice: true });
    if (result.ok) {
      const { side, priceEach, ...values } = result.values;
      if (side !== 'opening' && priceEach !== null && stock.trim() !== '') return onNext(tradeFromSlip({ ...values, side, priceEach, stock: stock.trim() }, slip));
    } else setProblems(result.problems);
    setIsFixing(true);
  }

  const facts: [string, string][] = [
    ['Price each', `US$${entry.priceEach}`],
    [entry.side === 'sell' ? 'Total received' : 'Total cost', showTotal(entry.totalHome)],
    ['Trade date', formatDate(entry.date)],
    ['Reference', entry.reference],
  ];
  return (
    <div ref={top} className={styles.checkSlip}>
      <SectionTitle title="Is this right?" note={note} />
      <img className={styles.slip} src={picture} alt="Your screenshot" />
      {slip.doubts.length > 0 && <Stack>{slip.doubts.map((doubt) => <Message key={doubt} tone="warning">{doubt}</Message>)}</Stack>}
      {isFixing ? (
        <Stack>
          <Field label="Company" value={stock} problem={stock.trim() === '' ? 'Enter the name on the screenshot.' : undefined} onChange={(event) => setStock(event.target.value)} />
          <Segments label="Kind of trade" value={entry.side} options={[{ value: 'buy', text: 'Buy' }, { value: 'sell', text: 'Sell' }]} onChange={(side) => setEntry({ ...entry, side })} />
          <div className={styles.pair}>
            <Field label="Units" inputMode="decimal" value={entry.units} problem={problems.units} onChange={edit('units')} />
            <Field label="Price each, US$" inputMode="decimal" value={entry.priceEach} problem={problems.priceEach} onChange={edit('priceEach')} />
          </div>
          <Field label={entry.side === 'sell' ? 'Total received, $' : 'Total cost, $'} hint="Total Value on the screenshot" inputMode="decimal" value={entry.totalHome} problem={problems.totalHome} onChange={edit('totalHome')} />
          <Field label="Trade date" type="date" max={today} value={entry.date} problem={problems.date} onChange={edit('date')} />
          <Field label="Reference" value={entry.reference} onChange={edit('reference')} />
        </Stack>
      ) : (
        <div className={styles.slipFacts}>
          <Card>
            <h3>{entry.side === 'sell' ? 'Sell' : 'Buy'} {entry.units} {stock}</h3>
            <dl>{facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd><Amounts>{value}</Amounts></dd></div>)}</dl>
          </Card>
        </div>
      )}
      <Stack><RateCheck currency="USD" entry={entry} /></Stack>
      <Actions>
        {!isFixing && <Button look="raised" onClick={() => setIsFixing(true)}>Fix something</Button>}
        <Button look="raised" onClick={() => onNext(null)}>Leave this one out</Button>
        <Button look="link" onClick={onCancel}>Cancel</Button>
      </Actions>
      <MainAction><Button onClick={approve}>{slip.doubts.length > 0 ? 'I’ve checked it' : 'Yes, it’s right'}</Button></MainAction>
    </div>
  );
}
