import { useState } from 'react';
import { Button, Dialog, Icon } from '../../ui';
import { CopyButton } from '../CopyButton';
import { useApp, useStore, useWorkspace } from '../hooks';
import { go } from '../router';
import styles from './home.module.css';

/** At the app's old address, once the new one is open: how to take the data across, which a browser can't do by itself. */
export function MovedNotice() {
  const { movedTo } = useApp();
  const { mode } = useWorkspace();
  const address = useStore(movedTo);
  const [isOpen, setIsOpen] = useState(false);
  if (mode === 'demo' || address === null) return null;

  function backUp(): void {
    // Home stays open beside the backup screen on an iPad, and this would cover both.
    setIsOpen(false);
    go({ screen: 'backup' });
  }

  return (
    <>
      <button type="button" className={styles.finishSetup} onClick={() => setIsOpen(true)}><Icon name="guide" size={22} />The app has a new address<Icon name="next" size={18} weight={2.5} /></button>
      {isOpen && (
        <Dialog label="Move to the new address">
          <h2 style={{ fontSize: 24 }}>Move to the new address</h2>
          <p style={{ margin: '8px 0', lineHeight: 1.4 }}>This copy still works and your data is safe here, but it gets no more updates. Your data doesn’t move by itself.</p>
          <ol style={{ margin: '0 0 14px', paddingLeft: 22, display: 'grid', gap: 8, lineHeight: 1.4 }}>
            <li>Find your backup passphrase. Your device may not fill it in at the new address. Look for “Muz Portfolio” in your saved passwords.</li>
            <li>Back up here, even if the light is green.</li>
            <li>Open <strong style={{ overflowWrap: 'anywhere' }}>{new URL(address).host}</strong> in Safari or Chrome, and add it to your Home Screen.</li>
            <li>Open it from its new icon, tap Restore, and pick the backup.</li>
            <li>Add your price keys again. Backups never hold them.</li>
            <li>Check that the cash and units match. From then on, use only the new icon. Don’t remove this one until they match on every device.</li>
          </ol>
          <Button onClick={backUp}>Back up now</Button>
          <div style={{ margin: '10px 0' }}><CopyButton text={address} label="Copy the new address" fallback={`Type this address in your browser: ${address}`} /></div>
          <Button look="link" onClick={() => setIsOpen(false)}>Close</Button>
        </Dialog>
      )}
    </>
  );
}
