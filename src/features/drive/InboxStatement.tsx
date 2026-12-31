import type { InboxItem } from '../../services';
import { Actions, Button, Card, formatMoney, Message, Note, Stack } from '../../ui';
import { useApp, useStore, useWorkspace } from '../hooks';
import { StatementLines, StockChanges } from './StatementParts';
import { describeState } from './statementText';

/** Everything on one statement, and what can be done with it. */
export function InboxStatement({ item, onLoad, onClose }: { item: InboxItem; onLoad(): void; onClose(): void }) {
  const { statements, areAmountsHidden } = useApp();
  const { choices } = useWorkspace();
  const isHidden = useStore(areAmountsHidden);
  const { statement, state, checksum } = item;
  const cash = formatMoney(statement.closing, { decimals: 2, isHidden });

  function accept(): void {
    choices.change({ accounts: [...choices.get().accounts, statement.account] });
    void statements.check().catch(() => undefined);
    onClose();
  }
  function leaveOut(): void {
    statements.settle([checksum]);
    onClose();
  }

  return (
    <>
      <Card>
        <div style={{ color: 'var(--muted)' }}>Closing cash</div>
        <strong style={{ fontSize: 26 }}>{cash}</strong>
        <div>{describeState(item, isHidden)}</div>
      </Card>
      {state.is === 'here' && <StockChanges statement={statement} />}
      <StatementLines statement={statement} />
      {state.is === 'new-account' && (
        <Stack>
          <Message tone="warning">
            Is this statement from the account in this portfolio? The sheet doesn’t hold the account’s name, so check it by the date and closing cash. The app remembers a yes.
          </Message>
        </Stack>
      )}
      {state.is === 'behind' && <Note>Settle the older one first. Its cash and units decide whether this one adds up.</Note>}
      <Actions>
        {state.is === 'new-account' && <Button onClick={accept}>Yes, it’s mine to load</Button>}
        {(state.is === 'ready' || state.is === 'unclear' || state.is === 'left-out') && <Button onClick={onLoad}>{state.is === 'left-out' ? 'Load it after all' : 'Check and load'}</Button>}
        {(state.is === 'ready' || state.is === 'unclear' || state.is === 'new-account') && <Button look="plain" onClick={leaveOut}>Leave it out</Button>}
        <Button look="link" onClick={onClose}>Back to the list</Button>
      </Actions>
    </>
  );
}
