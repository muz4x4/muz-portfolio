import { useState } from 'react';
import {
  buildPosition, cashNow, saveTrade, type Instrument, type Trade, type TradeEntry, type TradeValues,
} from '../../domain';
import {
  Actions, Button, Card, formatCash, formatPrice, formatUnits, MASK, Message, Note, Row, ScreenHeader,
} from '../../ui';
import { useApp, usePortfolio, useStore, useWorkspace } from '../hooks';
import { go, goBack, goInstead } from '../router';
import { TradeFacts } from './TradeFacts';
import { emptyEntry, TradeForm } from './TradeForm';
import styles from './trade.module.css';

interface Draft {
  instrument: Instrument;
  trade: Trade;
  entry: TradeEntry;
}

/** Adding a trade: type it, check it, then approve it. Nothing is saved before that. */
export function TradeScreen() {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [isChecking, setIsChecking] = useState(false);

  if (draft && isChecking) return <CheckTrade draft={draft} onBack={() => setIsChecking(false)} />;

  function check(chosen: Instrument, values: TradeValues, entry: TradeEntry): void {
    const trade: Trade = { ...values, id: crypto.randomUUID(), instrumentId: chosen.id, source: 'typed', enteredAt: Date.now() };
    setDraft({ instrument: chosen, trade, entry });
    setIsChecking(true);
  }

  return (
    <>
      <ScreenHeader title="Add a trade" subtitle="Nothing is added until you approve it." onBack={goBack} />
      {!draft && <Row icon="file" title="Load files" detail="Your whole history from IG or Yahoo" onClick={() => go({ screen: 'load-files' })} />}
      <TradeForm
        instrument={draft?.instrument ?? null} canChangeInstrument entry={draft?.entry ?? emptyEntry()}
        submitText="Check this trade" onSubmit={check}
      />
    </>
  );
}

function CheckTrade({ draft, onBack }: { draft: Draft; onBack(): void }) {
  const { instrument, trade } = draft;
  const { portfolio: store } = useWorkspace();
  const portfolio = usePortfolio();
  const isHidden = useStore(useApp().areAmountsHidden);
  const [withCash, setWithCash] = useState(true);
  const [problem, setProblem] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const result = saveTrade(portfolio, instrument, trade);
  const before = positionOf(portfolio, instrument.id);
  const after = result.ok ? positionOf(result.portfolio, instrument.id) : null;

  const current = cashNow(portfolio);
  /** Only a typed balance needs updating. One worked out from the files follows by itself. */
  const cash = current && current.source !== 'records' ? current.balance : null;
  const cashAfter = cash === null ? null : cash + (trade.side === 'sell' ? trade.totalHome : -trade.totalHome);
  const canUpdateCash = trade.side !== 'opening' && cashAfter !== null && cashAfter >= 0;
  const show = (amount: number | null) => (amount === null ? '–' : formatCash(amount, { isHidden, symbol: '$' }));
  const showUnits = (units: number) => (isHidden ? MASK : formatUnits(units));

  async function approve(): Promise<void> {
    setIsSaving(true);
    const entry = canUpdateCash && withCash && cashAfter !== null
      ? { id: crypto.randomUUID(), balance: cashAfter, enteredAt: Date.now(), note: `After ${trade.side === 'sell' ? 'selling' : 'buying'} ${formatUnits(trade.units)} ${instrument.symbol}` }
      : undefined;
    const refused = await store.saveTrade(instrument, trade, entry);
    setIsSaving(false);
    if (refused) setProblem(refused);
    else goInstead({ screen: 'stock', id: instrument.id });
  }

  const refusal = problem ?? (result.ok ? null : result.problem);

  return (
    <>
      <ScreenHeader title="Check this trade" onBack={onBack} />
      <Card>
        <TradeFacts trade={trade} instrument={instrument} action={<Button look="link" style={{ width: 'auto' }} onClick={onBack}>Edit</Button>} />
      </Card>
      <div style={{ height: 12 }} />
      {after && !problem && (
        <Card isBrand>
          <h2 style={{ fontSize: 18, marginBottom: 6 }}>After you approve</h2>
          <dl className={styles.changes}>
            <div><dt>Units held</dt><dd>{showUnits(before.units)} → {showUnits(after.units)}</dd></div>
            <div><dt>Average cost</dt><dd>{before.averageHome === null ? '–' : formatPrice(before.averageHome)} → {after.averageHome === null ? '–' : formatPrice(after.averageHome)}</dd></div>
          </dl>
          {canUpdateCash && (
            <label className={styles.cashChoice}>
              <input type="checkbox" checked={withCash} onChange={(event) => setWithCash(event.target.checked)} />
              <span>Update cash too</span>
              <strong>{withCash ? `${show(cash)} → ${show(cashAfter)}` : 'No change'}</strong>
            </label>
          )}
        </Card>
      )}
      {trade.side === 'buy' && cashAfter !== null && cashAfter < 0 && <Note>This costs more than the cash you’ve entered, so cash stays as it is. Update it yourself if you need to.</Note>}
      {refusal && <div style={{ padding: '0 12px' }}><Message tone="problem">{refusal}</Message></div>}
      <Actions>
        <Button disabled={isSaving || !result.ok} onClick={() => void approve()}>Approve and add</Button>
        <Button look="danger" onClick={() => goInstead({ screen: 'home' })}>Discard</Button>
      </Actions>
    </>
  );
}

function positionOf(portfolio: ReturnType<typeof usePortfolio>, instrumentId: string) {
  return buildPosition(portfolio.trades.filter((trade) => trade.instrumentId === instrumentId));
}
