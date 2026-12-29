import { useState } from 'react';
import { buildPosition } from '../../domain';
import { Actions, Button, formatUnits, Icon, Message, Row, SectionTitle } from '../../ui';
import { usePortfolio, useWorkspace } from '../hooks';
import { LoadFilesSteps } from '../load/LoadFilesSteps';
import { emptyEntry, TradeForm } from '../trade/TradeForm';
import { CashBox } from './CashBox';
import type { StepProps } from './SetupGuide';

/** More stocks than this are folded away, so what comes after them isn't pushed off the screen. */
const MOST_LISTED = 4;

/** What the user holds today, from a broker's files or typed one at a time. */
export function StocksStep({ isInTask, setIsInTask }: StepProps) {
  const { portfolio: store } = useWorkspace();
  const portfolio = usePortfolio();
  const [task, setTask] = useState<'load' | 'add'>('load');
  const [isListOpen, setIsListOpen] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const held = Object.values(portfolio.instruments).flatMap((instrument) => {
    const { units } = buildPosition(portfolio.trades.filter((trade) => trade.instrumentId === instrument.id));
    return units > 0 ? [{ instrument, units }] : [];
  });

  function start(next: 'load' | 'add'): void {
    setTask(next);
    setProblem(null);
    setIsInTask(true);
  }

  if (isInTask && task === 'load') {
    return (
      <>
        <LoadFilesSteps onLoaded={() => setIsInTask(false)} />
        <Actions><Button look="link" onClick={() => setIsInTask(false)}>Back to stocks and cash</Button></Actions>
      </>
    );
  }

  if (isInTask) {
    return (
      <>
        {problem && <div style={{ padding: '0 16px' }}><Message tone="problem">{problem}</Message></div>}
        <Actions><Button look="link" onClick={() => setIsInTask(false)}>Back to stocks and cash</Button></Actions>
        <TradeForm
          instrument={null} canChangeInstrument entry={emptyEntry('opening')} submitText="Add this stock"
          onSubmit={(instrument, values) => {
            void store.saveTrade(instrument, { ...values, id: crypto.randomUUID(), instrumentId: instrument.id, source: 'typed', enteredAt: Date.now() }).then((refused) => {
              setProblem(refused);
              if (!refused) setIsInTask(false);
            });
          }}
        />
      </>
    );
  }

  const isFolded = held.length > MOST_LISTED && !isListOpen;
  return (
    <>
      <Row
        icon="file" title="Load files from IG or Yahoo" detail="Choose all your IG and Yahoo files at once. Brings in your past trades too."
        onClick={() => start('load')}
      />
      <SectionTitle title="Stocks" note={`${held.length} added`} />
      <Row icon="trade" title="Add a stock by hand" detail="One at a time, with what you hold today" onClick={() => start('add')} />
      {held.length > MOST_LISTED && (
        <Row
          title={isFolded ? 'Show the stocks added' : 'Hide the stocks added'} detail={held.map(({ instrument }) => instrument.symbol).join(', ')}
          end={<Icon name={isFolded ? 'down' : 'up'} size={18} weight={2.5} />} onClick={() => setIsListOpen(isFolded)}
        />
      )}
      {!isFolded && held.map(({ instrument, units }) => <Row key={instrument.id} title={instrument.symbol} detail={instrument.name} end={<strong>{formatUnits(units)}</strong>} />)}
      <CashBox />
    </>
  );
}
