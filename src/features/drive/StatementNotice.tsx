import { Icon, IconButton } from '../../ui';
import { useApp, useRouteScreen, useStore, useWorkspace } from '../hooks';
import styles from '../Notices.module.css';
import { go } from '../router';
import { countOf, describeAdded } from './statementText';

/** Says that statements loaded by themselves, or that one needs the user. Never over the demo, whose data it isn't about. */
export function StatementNotice() {
  const { statements } = useApp();
  const { mode } = useWorkspace();
  const notice = useStore(statements.notice);
  const screen = useRouteScreen();
  // Their own screen has everything the notice says, and its Undo.
  if (!notice || mode === 'demo' || (notice.kind === 'loaded' && screen === 'loaded-statements')) return null;

  const isLoaded = notice.kind === 'loaded';
  function open(): void {
    // Looking isn't a yes to what was loaded, so Undo stays.
    if (!isLoaded) statements.dismiss();
    go({ screen: isLoaded ? 'loaded-statements' : 'statement-inbox' });
  }
  return (
    <div className={styles.notice}>
      <button type="button" className={styles.noticeText} onClick={open}>
        <Icon name={isLoaded ? 'tick' : 'warning'} />
        {isLoaded
          ? <span><strong>{countOf(notice.statements.length, 'statement')} loaded</strong>{describeAdded(notice)}<b className={styles.more}>See what changed</b></span>
          : <span><strong>A statement needs you</strong>Nothing on it was loaded. Tap to check it.</span>}
      </button>
      {isLoaded && notice.canUndo && <button type="button" className={styles.undo} onClick={() => void statements.undo()}>Undo</button>}
      <IconButton icon="close" label="Dismiss" onClick={statements.dismiss} />
    </div>
  );
}
