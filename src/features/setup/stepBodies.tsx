import { Actions, Button, Message, Note, Row, SectionTitle, Stack } from '../../ui';
import { BackupSteps } from '../backups/BackupScreen';
import { PassphraseForm } from '../backups/PassphraseForm';
import { RestoreSteps } from '../backups/RestoreScreen';
import { DriveSteps } from '../drive/DriveScreen';
import { useApp, usePortfolio, useStore } from '../hooks';
import { installStepsHere } from './installSteps';

export interface StepProps {
  next(): void;
  /**
   * True while the step is part-way through a longer task, such as loading files or adding a stock. The guide's own
   * buttons are hidden then, so Next can't be mistaken for the button that saves the task.
   */
  isInTask: boolean;
  setIsInTask(isInTask: boolean): void;
}

export function useHasData(): boolean {
  const { trades, cashEntries } = usePortfolio();
  return trades.length + cashEntries.length > 0;
}

export function useHasPassphrase(): boolean {
  return useStore(useApp().backups.hasPassphrase);
}

export function InstallStep() {
  const steps = installStepsHere();
  return (
    <>
      {steps.length > 0 && (
        <Stack>
          <ol style={{ margin: 0, paddingLeft: 22, fontSize: 17, lineHeight: 1.4, display: 'grid', gap: 12 }}>
            {steps.map((step) => <li key={step}>{step}</li>)}
          </ol>
        </Stack>
      )}
      <Note>Everything you enter stays on this device, and there’s no account. The price companies see which stocks you ask about, never how many you hold.</Note>
    </>
  );
}

export function StartStep({ next, isInTask: isRestoring, setIsInTask: setIsRestoring }: StepProps) {
  const app = useApp();
  if (isRestoring) {
    return (
      <>
        <RestoreSteps onRestored={() => { setIsRestoring(false); next(); }} />
        <Actions><Button look="link" onClick={() => setIsRestoring(false)}>Don’t restore</Button></Actions>
      </>
    );
  }
  return (
    <>
      <Row icon="guide" title="I’m new" detail="Set up from scratch" onClick={next} />
      <Row icon="play" title="Look around first" detail="Opens the demo, with made-up data" onClick={() => void app.enterDemo()} />
      <Row icon="file" title="Restore from a file" detail="iCloud Drive or this device" onClick={() => setIsRestoring(true)} />
      {app.drive.isOffered && <><SectionTitle title="Used it on another device?" /><DriveSteps isInGuide onJoined={next} /></>}
    </>
  );
}

/** Drive if the user wants it, and a file either way. */
export function FirstBackupStep() {
  const { isOffered } = useApp().drive;
  return (
    <>
      {isOffered && <><SectionTitle title="Google Drive" note="Backs up by itself" /><DriveSteps isInGuide /><SectionTitle title="Or to a file" /></>}
      <BackupSteps />
    </>
  );
}

export function PassphraseStep() {
  if (!useHasPassphrase()) return <PassphraseForm />;
  return (
    <Stack>
      <Message tone="good"><strong style={{ display: 'block', fontSize: 20 }}>Passphrase set ✓</strong>It will lock every backup from this device. To change it later, go to Settings, then Back up.</Message>
    </Stack>
  );
}
