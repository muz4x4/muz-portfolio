import { Card } from '../../ui';
import { useApp, useStore, useWorkspace } from '../hooks';

/** Off until the user turns it on, because it loads with nobody looking. */
export function AutomaticSwitch() {
  const { statements } = useApp();
  const { choices } = useWorkspace();
  const { loadsStatements } = useStore(choices);
  function change(isOn: boolean): void {
    choices.change({ loadsStatements: isOn });
    if (isOn) void statements.check().catch(() => undefined);
  }
  return (
    <div style={{ paddingTop: 12 }}>
      <Card>
        <label style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 44 }}>
          <input type="checkbox" style={{ width: 24, height: 24, flex: 'none' }} checked={loadsStatements} onChange={(event) => change(event.target.checked)} />
          <span><strong style={{ fontSize: 17 }}>Load clean statements by themselves</strong><br />Only when every stock is known and the cash agrees to the cent. You’ll see a message with Undo. Anything unclear waits for you.</span>
        </label>
      </Card>
    </div>
  );
}
