import { Icon, IconButton } from '../../ui';
import { useApp, useStore, useWorkspace } from '../hooks';
import styles from '../Notices.module.css';
import { go } from '../router';
import { countOf, describeAdded } from './statementText';

/** Says that statements loaded by themselves, or that one needs the user. Never over the demo, whose data it isn't about. */
export function StatementNotice() {
  const { statements } = useApp();
  const { mode } = useWorkspace();
  const notice = useStore(statements.notice);
  if (!notice || mode === 'demo') return null;

  const isLoaded = notice.kind === 'loaded';
  function open(): void {
    // Opening the list isn't a yes to what was loaded, so Undo stays.
    if (!isLoaded) statements.dismiss();
    go({ screen: 'statement-inbox' });
  }
  return (
    <div className={styles.notice}>
      <button type="button" className={styles.noticeText} onClick={open}>
        <Icon name={isLoaded ? 'tick' : 'warning'} />
        {isLoaded
          ? <span><strong>{countOf(notice.statements, 'statement')} loaded</strong>{describeAdded(notice)}</span>
          : <span><strong>A statement needs you</strong>Nothing on it was loaded. Tap to check it.</span>}
      </button>
      {isLoaded && notice.canUndo && <button type="button" className={styles.undo} onClick={() => void statements.undo()}>Undo</button>}
      <IconButton icon="close" label="Dismiss" onClick={statements.dismiss} />
    </div>
  );
}
