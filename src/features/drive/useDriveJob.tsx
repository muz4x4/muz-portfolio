import { useEffect, useState, type ReactNode } from 'react';
import type { OnStep } from '../../services';
import { Button, Dialog, Message, ProgressBar } from '../../ui';

export interface DriveJob {
  /** What is happening, such as "Backing up to Google Drive". */
  title: string;
  /** The last words shown, which the warning tells the user to wait for. */
  doneTitle: string;
  doneText: string;
  work(onStep: OnStep): Promise<void>;
  /** False when the answers given have to change first, such as a wrong passphrase. */
  canRetry?(): boolean;
  /** Runs once the user has seen that it worked and tapped Done. */
  onDone?: (() => void) | undefined;
}

type Stage = { is: 'working'; step: string; fraction: number } | { is: 'done' } | { is: 'failed'; problem: string };

/** Runs one job with Drive in a window that shows how it is going and how it ended. Render `jobWindow` where it outlives the job. */
export function useDriveJob(): { start(job: DriveJob): void; jobWindow: ReactNode } {
  const [job, setJob] = useState<DriveJob | null>(null);
  const [stage, setStage] = useState<Stage>(STARTING);

  function start(next: DriveJob): void {
    setJob(next);
    setStage(STARTING);
    next.work((step, fraction) => setStage({ is: 'working', step, fraction })).then(
      () => setStage({ is: 'done' }),
      (error: unknown) => setStage({ is: 'failed', problem: error instanceof Error ? error.message : 'That didn’t work. Try again.' }),
    );
  }

  function finish(): void {
    setJob(null);
    job?.onDone?.();
  }

  return { start, jobWindow: job && <JobWindow job={job} stage={stage} onRetry={() => start(job)} onClose={() => setJob(null)} onDone={finish} /> };
}

const STARTING: Stage = { is: 'working', step: 'Starting…', fraction: 0.05 };

function JobWindow({ job, stage, onRetry, onClose, onDone }: { job: DriveJob; stage: Stage; onRetry(): void; onClose(): void; onDone(): void }) {
  useScreenStaysOn(stage.is === 'working');
  const heading = stage.is === 'done' ? job.doneTitle : stage.is === 'failed' ? 'It didn’t finish' : job.title;
  return (
    <Dialog label={heading}>
      <h2 style={{ fontSize: 24 }}>{heading}</h2>
      <div style={{ display: 'grid', gap: 12, margin: '14px 0 16px' }}>
        {stage.is === 'working' && (
          <>
            <ProgressBar label={job.title} fraction={stage.fraction} />
            <div role="status">{stage.step}</div>
            <Message tone="warning"><strong>Don’t leave the app.</strong> Keep it open with the screen on until this says “{job.doneTitle}”.</Message>
          </>
        )}
        {stage.is === 'done' && <><ProgressBar label={job.title} fraction={1} /><Message tone="good">{job.doneText}</Message></>}
        {stage.is === 'failed' && <><Message tone="problem">{stage.problem}</Message><div>Your data on this device is safe.</div></>}
      </div>
      {stage.is === 'done' && <Button onClick={onDone}>Done</Button>}
      {stage.is === 'failed' && (job.canRetry?.() === false
        ? <Button onClick={onClose}>Go back</Button>
        : <><Button onClick={onRetry}>Try again</Button><Button look="link" onClick={onClose}>Close</Button></>)}
    </Dialog>
  );
}

/** Stops the device locking itself, which would cut the job short. Not every browser can, so the window says it too. */
function useScreenStaysOn(isNeeded: boolean): void {
  useEffect(() => {
    if (!isNeeded || !('wakeLock' in navigator)) return;
    const lock = navigator.wakeLock.request('screen').catch(() => null);
    return () => void lock.then((held) => held?.release()).catch(() => undefined);
  }, [isNeeded]);
}
