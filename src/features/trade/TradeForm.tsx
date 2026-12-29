import { useState, type FormEvent } from 'react';
import {
  buildPosition, localDate, readTradeEntry, type EntryProblems, type Instrument, type TradeEntry, type TradeSide, type TradeValues,
} from '../../domain';
import { Button, Field, formatUnits, MainAction, Row, Segments, Stack } from '../../ui';
import { currencySymbol } from '../currencySymbol';
import { usePortfolio, useToday } from '../hooks';
import { InstrumentPicker } from '../InstrumentPicker';
import { RateCheck } from './RateCheck';

const SIDES: { value: TradeSide; text: string }[] = [
  { value: 'buy', text: 'Buy' },
  { value: 'sell', text: 'Sell' },
  { value: 'opening', text: 'Already hold' },
];

interface TradeFormProps {
  instrument: Instrument | null;
  /** The stock can't change while editing. */
  canChangeInstrument: boolean;
  entry: TradeEntry;
  submitText: string;
  onCancel?(): void;
  onSubmit(instrument: Instrument, values: TradeValues, entry: TradeEntry): void;
}

export function emptyEntry(side: TradeSide = 'buy'): TradeEntry {
  return { side, units: '', priceEach: '', totalHome: '', date: localDate(Date.now()), reference: '' };
}

/** Typed details of one trade. Checks them, then hands them on. Saves nothing itself. */
export function TradeForm({ instrument: initial, canChangeInstrument, entry: initialEntry, submitText, onCancel, onSubmit }: TradeFormProps) {
  const [instrument, setInstrument] = useState(initial);
  const [entry, setEntry] = useState(initialEntry);
  const [problems, setProblems] = useState<EntryProblems>({});
  const portfolio = usePortfolio();
  const today = useToday();
  const isOpening = entry.side === 'opening';
  const edit = (field: keyof TradeEntry) => (event: { target: { value: string } }) => {
    setEntry({ ...entry, [field]: event.target.value });
    setProblems({ ...problems, [field]: undefined });
  };

  if (!instrument) {
    return <Stack><InstrumentPicker label="Stock" isForWatching={false} onPick={setInstrument} /></Stack>;
  }

  const held = buildPosition(portfolio.trades.filter((trade) => trade.instrumentId === instrument.id)).units;
  const symbol = currencySymbol(instrument.currency);

  function submit(event: FormEvent): void {
    event.preventDefault();
    if (!instrument) return;
    const result = readTradeEntry(entry, { today, needsPrice: !isOpening });
    if (result.ok) onSubmit(instrument, result.values, entry);
    else setProblems(result.problems);
  }

  return (
    <form onSubmit={submit} noValidate>
      <Row
        title={instrument.symbol} detail={`${instrument.name}. You hold ${formatUnits(held)}`}
        end={canChangeInstrument ? <Button look="link" style={{ width: 'auto' }} onClick={() => setInstrument(null)}>Change</Button> : <span />}
      />
      <Stack>
        <Segments label="Kind of trade" options={SIDES} value={entry.side} onChange={(side) => setEntry({ ...entry, side })} />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <Field label="Units" inputMode="decimal" value={entry.units} onChange={edit('units')} problem={problems.units} />
          <Field
            label={`${isOpening ? 'Average price' : 'Price each'}, ${symbol}`} inputMode="decimal" value={entry.priceEach} onChange={edit('priceEach')}
            problem={problems.priceEach} hint={isOpening ? 'If you know it' : undefined}
          />
        </div>
        <Field
          label={entry.side === 'sell' ? 'Total received, $' : 'Total cost, $'} inputMode="decimal" value={entry.totalHome} onChange={edit('totalHome')}
          problem={problems.totalHome} hint={instrument.currency === 'AUD' ? undefined : 'Use the total in Australian dollars from your broker, not a market rate'}
        />
        <RateCheck currency={instrument.currency} entry={entry} />
        <Field
          label={isOpening ? 'Count it from' : 'Trade date'} type="date" value={entry.date} onChange={edit('date')} problem={problems.date}
          max={today} hint={isOpening ? 'Charts and gains over time start here' : undefined}
        />
        {!isOpening && (
          <Field label="Reference, if you have one" value={entry.reference} onChange={edit('reference')} hint="Stops the same trade being added twice" />
        )}
      </Stack>
      <MainAction>
        {onCancel && <Button look="plain" onClick={onCancel}>Cancel</Button>}
        <Button type="submit">{submitText}</Button>
      </MainAction>
    </form>
  );
}
