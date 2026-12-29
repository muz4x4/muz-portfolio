import { useState, type FormEvent } from 'react';
import {
  buildPosition, localDate, parseAmount, readTradeEntry, type EntryProblems, type Instrument, type TradeEntry, type TradeSide, type TradeValues,
} from '../../domain';
import { Button, Field, formatPrice, formatUnits, MainAction, Message, Row, Segments, Stack } from '../../ui';
import { currencySymbol } from '../currencySymbol';
import { usePortfolio, useToday, useWorkspace } from '../hooks';
import { InstrumentPicker } from '../InstrumentPicker';

const SIDES: { value: TradeSide; text: string }[] = [
  { value: 'buy', text: 'Buy' },
  { value: 'sell', text: 'Sell' },
  { value: 'opening', text: 'Already hold' },
];
/** A bigger gap than this between the typed total and today's rate is more likely a slip than a real price. */
const SUSPICIOUS_GAP = 0.1;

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
        <RateCheck instrument={instrument} entry={entry} />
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

/** Points out a total that doesn't fit the price and today's exchange rate, such as a missing zero. */
function RateCheck({ instrument, entry }: { instrument: Instrument; entry: TradeEntry }) {
  const { market } = useWorkspace();
  const rate = market.view.rateOf(instrument.currency);
  const units = parseAmount(entry.units);
  const priceEach = parseAmount(entry.priceEach);
  const total = parseAmount(entry.totalHome);
  if (entry.side === 'opening' || !units || !priceEach || !total || rate === null) return null;
  const expected = units * priceEach * rate;
  if (Math.abs(total / expected - 1) <= SUSPICIOUS_GAP) return null;
  return <Message tone="warning">At today’s rate that would be about {formatPrice(expected)}. Check the units, price and total.</Message>;
}
