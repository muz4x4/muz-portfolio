import { useApp } from '../hooks';
import { useDriveJob } from './useDriveJob';

export const INTERRUPTED = 'Your backup was interrupted, so it’s starting again';

/** The one way a backup to Drive is started by hand, or started again after an interruption. */
export function useBackUpToDrive(title = 'Backing up to Google Drive') {
  const { drive, unfinishedBackups } = useApp();
  const { start, ...job } = useDriveJob();
  return {
    ...job,
    start: () => start({
      title,
      doneTitle: 'Backed up',
      doneText: 'Your backup is in Google Drive.',
      titleAfterLeaving: INTERRUPTED,
      work: (onStep) => unfinishedBackups.runDrive(drive.backUpNow, onStep),
    }),
  };
}
