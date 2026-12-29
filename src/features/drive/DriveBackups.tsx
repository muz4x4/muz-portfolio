import { useEffect, useState } from 'react';
import type { DriveBackup } from '../../services';
import { formatDateTime, Note, Row, SectionTitle } from '../../ui';
import { useApp, useStore } from '../hooks';
import { DriveProblem, useNeedsSignIn } from './SignInButton';

/** The backups in the user's Drive, newest first. Shows nothing until Drive is connected. */
export function DriveBackups({ onChoose }: { onChoose(name: string, text: string): Promise<void> }) {
  const { drive } = useApp();
  const { stage } = useStore(drive.state);
  const needsSignIn = useNeedsSignIn();
  const isOn = stage === 'on';
  const [list, setList] = useState<DriveBackup[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [opening, setOpening] = useState<string | null>(null);

  useEffect(() => {
    if (!isOn) return;
    let isCurrent = true;
    drive.listBackups().then((found) => isCurrent && setList(found), () => isCurrent && setProblem('The list in Google Drive couldn’t be read. Check your connection, or use a file.'));
    return () => {
      isCurrent = false;
    };
  }, [drive, isOn]);

  if (!isOn) return null;

  async function open({ id, name }: DriveBackup): Promise<void> {
    setOpening(id);
    setProblem(null);
    try {
      await onChoose(name, await drive.readBackup(id));
    } catch {
      setProblem('That backup couldn’t be opened. Try another.');
    } finally {
      setOpening(null);
    }
  }

  return (
    <>
      <SectionTitle title="In Google Drive" note="Newest first" />
      {!list && !problem && !needsSignIn && <Note>Getting the list…</Note>}
      {list?.length === 0 && <Note>No backups yet.</Note>}
      {list?.map((backup) => (
        <Row key={backup.id} icon="backup" title={formatDateTime(backup.madeAt)} detail={opening === backup.id ? 'Opening…' : undefined} onClick={() => void open(backup)} />
      ))}
      <DriveProblem problem={problem} />
      <SectionTitle title="Or from a file" />
    </>
  );
}
