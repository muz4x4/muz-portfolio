import { useEffect, useState, type ReactNode } from 'react';
import type { OnStep } from '../../services';
import { Button, Card, Dialog, Message, ProgressBar } from '../../ui';
import { useApp, useStore } from '../hooks';
import { SignInButton } from './SignInButton';

export interface DriveJob {
  /** What is happening, such as "Backing up to Google Drive". */
  title: string;
  /** The last words shown, which the warning tells the user to wait for. */
  doneTitle: string;
  doneText: string;
  work(onStep: OnStep): Promise<void>;
  /** False when the answers given have to change first, such as a wrong passphrase. */
  canRetry?(): boolean;
  /** For work that is safe to do twice. If it fails because the user left the app, it begins again under this title when they return. */
  titleAfterLeaving?: string;
  /** Runs once the user has seen that it worked and tapped Done. */
  onDone?: (() => void) | undefined;
}

type Stage = { is: 'working'; step: string; fraction: number } | { is: 'done' } | { is: 'failed'; problem: string };

/**
 * Runs one job with Drive, and shows how it is going and how it ended. Render one of the two where it
 * outlives the job: `jobWindow` over everything, or `jobPanel` in the place of the button that started it.
 */
export function useDriveJob(): { start(job: DriveJob): void; isWorking: boolean; jobWindow: ReactNode; jobPanel: ReactNode } {
  const [job, setJob] = useState<DriveJob | null>(null);
  const [stage, setStage] = useState<Stage>(STARTING);

  function start(next: DriveJob): void {
    setJob(next);
    setStage(STARTING);
    const hasLeft = watchForLeaving();
    next.work((step, fraction) => setStage({ is: 'working', step, fraction })).then(
      () => {
        hasLeft();
        setStage({ is: 'done' });
      },
      async (error: unknown) => {
        if (hasLeft() && next.titleAfterLeaving) {
          await untilSeen();
          return start({ ...next, title: next.titleAfterLeaving });
        }
        setStage({ is: 'failed', problem: error instanceof Error ? error.message : 'That didn’t work. Try again.' });
      },
    );
  }

  function finish(): void {
    setJob(null);
    job?.onDone?.();
  }

  const isWorking = job !== null && stage.is === 'working';
  useScreenStaysOn(isWorking);
  return {
    start,
    isWorking,
    jobWindow: job && <JobWindow job={job} stage={stage} onRetry={() => start(job)} onClose={() => setJob(null)} onDone={finish} />,
    jobPanel: job && <JobPanel job={job} stage={stage} />,
  };
}

const STARTING: Stage = { is: 'working', step: 'Starting…', fraction: 0.05 };
/** A device needs a moment to find its connection again. */
const RECONNECT_FOR = 1_500;

/** Stops watching when asked, and says whether the app went out of sight. */
function watchForLeaving(): () => boolean {
  let hasLeft = document.hidden;
  const look = () => (hasLeft ||= document.hidden);
  document.addEventListener('visibilitychange', look);
  return () => {
    document.removeEventListener('visibilitychange', look);
    return hasLeft;
  };
}

async function untilSeen(): Promise<void> {
  while (document.hidden) await new Promise((resolve) => document.addEventListener('visibilitychange', resolve, { once: true }));
  await new Promise((resolve) => setTimeout(resolve, RECONNECT_FOR));
}

const headingOf = (job: DriveJob, stage: Stage) => (stage.is === 'done' ? job.doneTitle : stage.is === 'failed' ? 'It didn’t finish' : job.title);

function JobWindow({ job, stage, onRetry, onClose, onDone }: { job: DriveJob; stage: Stage; onRetry(): void; onClose(): void; onDone(): void }) {
  const heading = headingOf(job, stage);
  const needsSignIn = useNeedsSignIn(stage);
  return (
    <Dialog label={heading}>
      <h2 style={{ fontSize: 24 }}>{heading}</h2>
      <div style={{ margin: '14px 0 16px' }}><JobProgress job={job} stage={stage} /></div>
      {stage.is === 'done' && <Button onClick={onDone}>Done</Button>}
      {stage.is === 'failed' && (job.canRetry?.() === false
        ? <Button onClick={onClose}>Go back</Button>
        : <>{!needsSignIn && <Button onClick={onRetry}>Try again</Button>}<Button look="link" onClick={onClose}>Close</Button></>)}
    </Dialog>
  );
}

/** `aria-busy` also keeps the app from leaving to renew the sign-in (see `scheduleDriveSync`). */
function JobPanel({ job, stage }: { job: DriveJob; stage: Stage }) {
  return (
    <Card>
      <section aria-label={job.title} aria-busy={stage.is === 'working'}>
        <h2 style={{ fontSize: 22, marginBottom: 12 }}>{headingOf(job, stage)}</h2>
        <JobProgress job={job} stage={stage} />
      </section>
    </Card>
  );
}

/** Trying again can't work until the user has signed in. */
function useNeedsSignIn(stage: Stage): boolean {
  const { status } = useStore(useApp().drive.state);
  return stage.is === 'failed' && status === 'sign-in';
}

function JobProgress({ job, stage }: { job: DriveJob; stage: Stage }) {
  const needsSignIn = useNeedsSignIn(stage);
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      {stage.is === 'working' && (
        <>
          <ProgressBar label={job.title} fraction={stage.fraction} />
          <div role="status">{stage.step}</div>
          <Message tone="warning"><strong>Don’t leave the app.</strong> Keep it open with the screen on until this says “{job.doneTitle}”.</Message>
        </>
      )}
      {stage.is === 'done' && <><ProgressBar label={job.title} fraction={1} /><Message tone="good">{job.doneText}</Message></>}
      {stage.is === 'failed' && <><Message tone="problem">{stage.problem}</Message><div>Your data on this device is safe.</div>{needsSignIn && <SignInButton text="Sign in to Google" />}</>}
    </div>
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
