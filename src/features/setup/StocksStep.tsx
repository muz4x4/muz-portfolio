import { useState } from 'react';
import { buildPosition } from '../../domain';
import { Actions, Button, formatUnits, Message, Row, SectionTitle } from '../../ui';
import { usePortfolio, useWorkspace } from '../hooks';
import { LoadFilesSteps } from '../load/LoadFilesSteps';
import { emptyEntry, TradeForm } from '../trade/TradeForm';
import { CashBox } from './CashBox';
import type { StepProps } from './SetupGuide';

/** What the user holds today, from a broker's files or typed one at a time. */
export function StocksStep({ isInTask: isLoading, setIsInTask: setIsLoading }: StepProps) {
  const { portfolio: store } = useWorkspace();
  const portfolio = usePortfolio();
  const [added, setAdded] = useState(0);
  const [isAdding, setIsAdding] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const held = Object.values(portfolio.instruments).flatMap((instrument) => {
    const { units } = buildPosition(portfolio.trades.filter((trade) => trade.instrumentId === instrument.id));
    return units > 0 ? [{ instrument, units }] : [];
  });

  if (isLoading) {
    return (
      <>
        <LoadFilesSteps onLoaded={() => setIsLoading(false)} />
        <Actions><Button look="link" onClick={() => setIsLoading(false)}>Back to stocks and cash</Button></Actions>
      </>
    );
  }

  return (
    <>
      <Row
        icon="file" title="Load files from IG or Yahoo" detail="Choose all your IG and Yahoo files at once. Brings in your past trades too."
        onClick={() => setIsLoading(true)}
      />
      <SectionTitle title="Stocks" note={`${held.length} added`} />
      {held.map(({ instrument, units }) => <Row key={instrument.id} title={instrument.symbol} detail={instrument.name} end={<strong>{formatUnits(units)}</strong>} />)}
      {isAdding ? (
        <>
          <TradeForm
            key={added} instrument={null} canChangeInstrument entry={emptyEntry('opening')} submitText="Add this stock"
            onSubmit={(instrument, values) => {
              void store.saveTrade(instrument, { ...values, id: crypto.randomUUID(), instrumentId: instrument.id, source: 'typed', enteredAt: Date.now() }).then((refused) => {
                setProblem(refused);
                if (!refused) {
                  setAdded(added + 1);
                  setIsAdding(false);
                }
              });
            }}
          />
          {problem && <div style={{ padding: '0 16px' }}><Message tone="problem">{problem}</Message></div>}
        </>
      ) : <Actions><Button look="plain" onClick={() => setIsAdding(true)}>Add a stock by hand</Button></Actions>}
      <CashBox />
    </>
  );
}
