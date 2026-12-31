import { useState } from 'react';
import { cashChange, type LoadedStatement } from '../../services';
import { Actions, Button, formatCash, formatDate, formatMove, Icon, Note, Row, ScreenHeader } from '../../ui';
import { useApp, useStore, useWorkspace } from '../hooks';
import { go, goBack } from '../router';
import styles from './drive.module.css';
import { StatementLines, StockChanges } from './StatementParts';
import { countOf, describeAdded, describeLoaded } from './statementText';

/** What each statement that has just loaded by itself changed. Older ones are in the statement inbox. */
export function LoadedStatementsScreen() {
  const { statements } = useApp();
  const { mode } = useWorkspace();
  const notice = useStore(statements.notice);
  const loaded = mode === 'real' && notice?.kind === 'loaded' ? notice : null;
  // Kept while the screen closes, or it would flash as empty after Undo or Done.
  const [shown, setShown] = useState(loaded);
  if (loaded && loaded !== shown) setShown(loaded);

  function finish(work: () => unknown): void {
    goBack();
    void work();
  }

  if (!shown) {
    return (
      <>
        <ScreenHeader title="Statements loaded" onBack={goBack} />
        <Note>Nothing new to show. Statements loaded earlier are in the Statement inbox, under Done.</Note>
        <Actions><Button look="raised" onClick={() => go({ screen: 'statement-inbox' })}>Statement inbox</Button></Actions>
      </>
    );
  }
  const newestFirst = [...shown.statements].reverse();
  return (
    <>
      <ScreenHeader title="Statements loaded" subtitle={countOf(shown.statements.length, 'statement')} onBack={goBack} />
      <Note>{describeAdded(shown)}</Note>
      {newestFirst.map((item) => <Loaded key={item.checksum} item={item} isOpen={newestFirst.length === 1} />)}
      <Actions>
        <Button onClick={() => finish(statements.dismiss)}>Done</Button>
        {shown.canUndo && <Button look="plain" onClick={() => finish(statements.undo)}>{newestFirst.length === 1 ? 'Undo it' : 'Undo them all'}</Button>}
      </Actions>
    </>
  );
}

function Loaded({ item: { statement, newIds }, isOpen }: { item: LoadedStatement; isOpen: boolean }) {
  const { areAmountsHidden } = useApp();
  const isHidden = useStore(areAmountsHidden);
  const { closing, printedOn } = statement;
  const change = cashChange(statement, newIds);
  return (
    <details className={styles.loaded} open={isOpen}>
      <summary>
        <Icon name="next" size={18} />
        <span><b>{formatDate(printedOn)}</b><small>{describeLoaded(statement, newIds)}</small><em>Cash agrees to the cent</em></span>
        {change !== 0 && <strong>{formatMove(change, { decimals: 2, isHidden })}<small>cash</small></strong>}
      </summary>
      <h3>What changed</h3>
      <Row
        title={change === 0 ? 'Cash: no change' : `Cash: ${formatCash(closing - change, { isHidden })} → ${formatCash(closing, { isHidden })}`}
        detail={change === 0 ? `Still ${formatCash(closing, { isHidden })}` : 'Before and after this statement'}
      />
      <StockChanges statement={statement} newIds={newIds} />
      <h3>On the statement</h3>
      <StatementLines statement={statement} newIds={newIds} />
    </details>
  );
}
