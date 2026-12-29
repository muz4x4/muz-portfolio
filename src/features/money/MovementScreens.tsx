import { useState } from 'react';
import {
  cashNow, deleteMovement, emptyMovementEntry, isCashSetAfter, movementEntryOf, saveMovement, typeCash, type CashNow, type Movement,
  type MovementValues,
} from '../../domain';
import { Actions, Button, Card, formatDateTime, formatMoney, Message, Note, Row, ScreenHeader } from '../../ui';
import { useApp, usePortfolio, useStore, useToday, useWorkspace } from '../hooks';
import { goBack } from '../router';
import tradeStyles from '../trade/trade.module.css';
import { MovementForm } from './MovementForm';
import { KIND_NAMES } from './movementText';

/** Adding money in or out. The cash balance can change with it, as one step to undo. */
export function AddMovementScreen() {
  const { portfolio: store } = useWorkspace();
  const portfolio = usePortfolio();
  const today = useToday();
  /** Null until the user chooses, so that the suggestion can follow the date. */
  const [cashChoice, setCashChoice] = useState<boolean | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const current = cashNow(portfolio);
  /** Only a typed balance needs updating. One worked out from the files follows by itself. */
  const cash = current?.source === 'records' ? null : current;
  // Nothing can come out before something goes in, so money in comes first.
  const firstKind = portfolio.movements.some(({ kind }) => kind === 'money-in') ? 'money-out' : 'money-in';

  const withCash = ({ date }: MovementValues) => cashChoice ?? !isCashSetAfter(portfolio, date);

  async function add(values: MovementValues): Promise<void> {
    setIsSaving(true);
    const movement: Movement = { ...values, id: crypto.randomUUID(), reference: null, source: 'typed', enteredAt: Date.now() };
    const problem = await store.edit((data) => {
      const saved = saveMovement(data, movement);
      const balance = balanceAfter(cash, values);
      if (balance === null || balance < 0 || !withCash(values)) return saved;
      return typeCash(saved, { id: crypto.randomUUID(), balance, enteredAt: movement.enteredAt, note: `After: ${KIND_NAMES[values.kind].toLowerCase()}` });
    });
    setIsSaving(false);
    if (!problem) goBack();
  }

  return (
    <>
      <ScreenHeader title="Add money in or out" onBack={goBack} />
      <MovementForm entry={emptyMovementEntry(firstKind, today)} submitText="Add" onSubmit={(values) => { if (!isSaving) void add(values); }}>
        {(values) => cash && <CashChoice cash={cash} values={values} isTicked={values ? withCash(values) : cashChoice ?? true} onChange={setCashChoice} />}
      </MovementForm>
    </>
  );
}

function CashChoice({ cash, values, isTicked, onChange }:
  { cash: CashNow; values: MovementValues | null; isTicked: boolean; onChange(isTicked: boolean): void }) {
  const portfolio = usePortfolio();
  const isHidden = useStore(useApp().areAmountsHidden);
  const after = balanceAfter(cash, values);
  if (after !== null && after < 0) return <Note>This is more than the cash you’ve entered, so cash stays as it is. Update it yourself if you need to.</Note>;
  const show = (amount: number) => formatMoney(amount, { symbol: '$', decimals: amount % 1 === 0 ? 0 : 2, isHidden });
  return (
    <>
      <div style={{ height: 8 }} />
      <Card isBrand>
        <label className={tradeStyles.cashChoice}>
          <input type="checkbox" checked={isTicked} onChange={(event) => onChange(event.target.checked)} />
          <span>Update cash too</span>
          <strong>{!isTicked ? 'No change' : after !== null && `${show(cash.balance)} → ${show(after)}`}</strong>
        </label>
      </Card>
      {values && isCashSetAfter(portfolio, values.date) && (
        <Note>You set your cash after this date, on {formatDateTime(cash.enteredAt ?? 0)}, so it probably counts this already.</Note>
      )}
    </>
  );
}

function balanceAfter(cash: CashNow | null, values: MovementValues | null): number | null {
  // Whole cents, so that adding decimals never leaves a stray fraction in a balance.
  return cash && values ? Math.round((cash.balance + values.amount) * 100) / 100 : null;
}

/** Changing or deleting money in or out that was already added. */
export function EditMovementScreen({ movement }: { movement: Movement }) {
  const { portfolio: store } = useWorkspace();
  const portfolio = usePortfolio();
  const [isDeleting, setIsDeleting] = useState(false);

  async function finish(change: Promise<string | null>): Promise<void> {
    if (!(await change)) goBack();
  }

  return (
    <>
      <ScreenHeader title="Edit money in or out" onBack={goBack} />
      {movement.source === 'file' && (
        <div style={{ padding: '0 12px 8px' }}>
          <Message tone="warning">This came from a broker’s file. If you change or delete it, loading that file again may bring it back.</Message>
        </div>
      )}
      <MovementForm
        entry={movementEntryOf(movement)} submitText="Save changes"
        onSubmit={(values) => void finish(store.edit((data) => saveMovement(data, { ...movement, ...values })))}
      />
      <Actions>
        {isDeleting
          ? <Row title="Delete this?" detail="You can bring it back in Settings, Changes, until you close the app." end={<Button look="danger" style={{ width: 'auto' }} onClick={() => void finish(store.edit((data) => deleteMovement(data, movement.id)))}>Delete</Button>} />
          : <Button look="danger" onClick={() => setIsDeleting(true)}>Delete</Button>}
      </Actions>
      <Note>{cashNow(portfolio)?.source === 'records' ? 'Cash follows by itself.' : 'Cash stays as it is. Update it yourself if you need to.'}</Note>
    </>
  );
}
