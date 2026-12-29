import { useState } from 'react';
import { cashNow, listUserChanges, type Instrument, type Trade, type TradeEntry } from '../../domain';
import { Actions, Button, Card, Message, Note, Row, ScreenHeader } from '../../ui';
import { usePortfolio, useWorkspace } from '../hooks';
import { goBack } from '../router';
import { TradeFacts } from './TradeFacts';
import { TradeForm } from './TradeForm';
import { UserChangeCard } from './UserChangeCard';

/** One trade that was already added. One from a broker's file opens to read, so a slip of the finger can't change it. */
export function EditTradeScreen({ instrument, trade }: { instrument: Instrument; trade: Trade }) {
  const isFromBroker = trade.source === 'file';
  const [isEditing, setIsEditing] = useState(!isFromBroker);
  const [problem, setProblem] = useState<string | null>(null);
  const cancel = () => (isFromBroker ? setIsEditing(false) : goBack());

  return isEditing
    ? <EditTrade instrument={instrument} trade={trade} onCancel={cancel} />
    : <BrokerTrade instrument={instrument} trade={trade} problem={problem} onProblem={setProblem} onCorrect={() => setIsEditing(true)} />;
}

function BrokerTrade({ instrument, trade, problem, onProblem, onCorrect }:
  { instrument: Instrument; trade: Trade; problem: string | null; onProblem(problem: string | null): void; onCorrect(): void }) {
  const { portfolio: store } = useWorkspace();
  const change = listUserChanges(usePortfolio()).find(({ yours }) => yours?.id === trade.id);
  return (
    <>
      <ScreenHeader title="Trade" subtitle={change ? 'You’ve corrected this one' : 'From your broker’s file'} onBack={goBack} />
      <Card><TradeFacts trade={trade} instrument={instrument} /></Card>
      {change && <div style={{ paddingTop: 12 }}><UserChangeCard change={change} onPutBack={() => void store.putBack(trade.id).then(onProblem)} /></div>}
      {problem && <div style={{ padding: '12px 12px 0' }}><Message tone="problem">{problem}</Message></div>}
      <Note>Your broker’s record is almost always right. If it isn’t, you can <button type="button" onClick={onCorrect} style={{ color: 'var(--accent)', textDecoration: 'underline', padding: '12px 0' }}>correct this trade</button>. The app keeps the broker’s figures, so you can put them back.</Note>
    </>
  );
}

function EditTrade({ instrument, trade, onCancel }: { instrument: Instrument; trade: Trade; onCancel(): void }) {
  const { portfolio: store } = useWorkspace();
  const portfolio = usePortfolio();
  const [problem, setProblem] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const isFromBroker = trade.source === 'file';

  async function finish(change: Promise<string | null>): Promise<void> {
    const refused = await change;
    if (refused) setProblem(refused);
    else goBack();
  }

  const entry: TradeEntry = {
    side: trade.side,
    units: String(trade.units),
    priceEach: trade.priceEach === null ? '' : String(trade.priceEach),
    totalHome: String(trade.totalHome),
    date: trade.date,
    reference: trade.reference ?? '',
  };

  return (
    <>
      <ScreenHeader title={isFromBroker ? 'Correct this trade' : 'Edit trade'} onBack={onCancel} />
      <TradeForm
        instrument={instrument} canChangeInstrument={false} entry={entry} submitText="Save changes" onCancel={onCancel}
        onSubmit={(_instrument, values) => void finish(store.saveTrade(instrument, { ...trade, ...values }))}
      />
      {problem && <div style={{ padding: '0 12px' }}><Message tone="problem">{problem}</Message></div>}
      <Actions>
        {isDeleting
          ? <Row title="Delete this trade?" detail={isFromBroker ? 'You can put it back later, in Settings, Changes.' : 'You can bring it back in Settings, Changes, until you close the app.'} end={<Button look="danger" style={{ width: 'auto' }} onClick={() => void finish(store.deleteTrades([trade.id]))}>Delete</Button>} />
          : <Button look="danger" onClick={() => setIsDeleting(true)}>Delete this trade</Button>}
      </Actions>
      <Note>Changing or deleting recalculates your units, average price and gains. {cashNow(portfolio)?.source === 'records' ? 'Cash follows by itself.' : 'Cash stays as it is.'}</Note>
    </>
  );
}
