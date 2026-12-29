import { Button, Dialog } from '../ui';
import { useApp, useStore, useWorkspace } from './hooks';

/** A change that wasn't saved must never pass unnoticed, whichever screen made it. */
export function SaveProblem() {
  const { portfolio } = useWorkspace();
  const problem = useStore(portfolio.saveProblem);
  if (!problem) return null;
  return (
    <Dialog label="That wasn’t saved">
      <h2 style={{ fontSize: 24 }}>That wasn’t saved</h2>
      <p style={{ margin: '14px 0 16px', fontSize: 16, lineHeight: 1.45 }}>{problem}</p>
      <Button onClick={portfolio.dismissSaveProblem}>OK</Button>
    </Dialog>
  );
}

/** The choice works until the app closes, so this only warns. */
export function UnsavedSetting() {
  const { isSettingUnsaved, dismissUnsavedSetting } = useApp();
  if (!useStore(isSettingUnsaved)) return null;
  return (
    <Dialog label="That setting wasn’t saved">
      <h2 style={{ fontSize: 24 }}>That setting wasn’t saved</h2>
      <p style={{ margin: '14px 0 16px', fontSize: 16, lineHeight: 1.45 }}>It will work until you close the app, then go back to what it was. The device may be low on space. Your trades and cash haven’t been changed.</p>
      <Button onClick={dismissUnsavedSetting}>OK</Button>
    </Dialog>
  );
}
