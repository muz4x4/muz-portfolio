import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Actions, Button, Icon, MainAction, Message, Note, Row, ScreenHeader, SectionTitle, Stack } from '../../ui';
import { BackupSteps } from '../backups/BackupScreen';
import { PassphraseForm } from '../backups/PassphraseForm';
import { RestoreSteps } from '../backups/RestoreScreen';
import { DriveSteps } from '../drive/DriveScreen';
import { EmailStatementsStep } from '../drive/EmailSteps';
import { useApp, usePortfolio, useStore, useWorkspace } from '../hooks';
import { go } from '../router';
import { KeyForm } from '../settings/KeyForm';
import { OwnRiskLine } from '../OwnRiskLine';
import { WatchlistEditor } from '../watchlist/WatchlistScreen';
import { installStepsHere } from './installSteps';
import styles from './setup.module.css';
import { StocksStep } from './StocksStep';

export interface StepProps {
  next(): void;
  /**
   * True while the step is part-way through a longer task, such as loading files or adding a stock. The guide's own
   * buttons are hidden then, so Next can't be mistaken for the button that saves the task.
   */
  isInTask: boolean;
  setIsInTask(isInTask: boolean): void;
}

interface Step {
  title: string;
  intro: string;
  /** For the overview: why it's worth doing, and roughly how long it takes. */
  why: string;
  minutes: string;
  Body(props: StepProps): ReactNode;
  /** Shown as already ticked, so nothing is asked for twice. */
  useIsDone(): boolean;
  /** Set when the step says so itself, so it isn't said twice. */
  saysWhenDone?: boolean;
  /**
   * What the Next button says until the step is done, for steps with a main button of their own.
   * Next becomes the main button once they are.
   */
  nextUntilDone?: string;
}

const SKIP = 'Skip for now';

const STEPS: Step[] = [
  { title: 'Keep it handy', why: 'Puts the app on your Home Screen, so your data stays in one place.', minutes: '1 min', intro: 'Do this first. The browser and the icon keep separate data, so always open it the same way.', Body: InstallStep, useIsDone: () => installStepsHere().length === 0 },
  { title: 'New here, or restoring?', why: 'Start fresh, look around the demo, or bring back a backup.', minutes: 'Under 1 min', intro: 'Restoring brings back everything except your price keys.', Body: StartStep, useIsDone: useHasData, nextUntilDone: 'Next' },
  { title: 'Live US prices', why: 'A free Finnhub key gives you stock prices as they move. Needs an email.', minutes: '3 min', intro: 'A free Finnhub key.', Body: () => <KeyForm name="finnhub" />, useIsDone: () => useStore(useApp().keys).finnhub, saysWhenDone: true, nextUntilDone: SKIP },
  { title: 'History and exchange rate', why: 'A free Twelve Data key draws the graphs and turns US dollars into Australian dollars. Needs an email.', minutes: '3 min', intro: 'A free Twelve Data key.', Body: () => <KeyForm name="twelveData" />, useIsDone: () => useStore(useApp().keys).twelveData, saysWhenDone: true, nextUntilDone: SKIP },
  { title: 'Choose a passphrase', why: 'Locks your backups, so only you can open them.', minutes: '1 min', intro: 'It locks your backups.', Body: PassphraseStep, useIsDone: useHasPassphrase, saysWhenDone: true, nextUntilDone: SKIP },
  { title: 'Your stocks and cash', why: 'Loads what you own from your broker’s files, or you type it in.', minutes: '5 to 10 min', intro: 'Load your broker’s files, or type in what you hold today.', Body: StocksStep, useIsDone: useHasData, nextUntilDone: SKIP },
  { title: 'Watchlist', why: 'Follows prices of things you don’t own.', minutes: '1 min', intro: 'Prices you want to follow for things you don’t own. You can skip this and add them later.', Body: WatchlistEditor, useIsDone: () => usePortfolio().watchlist.length > 0, nextUntilDone: SKIP },
  { title: 'Make your first backup', why: 'A safe copy, in case you lose this device.', minutes: '1 min', intro: 'A safe copy of all you’ve entered.', Body: FirstBackupStep, useIsDone: () => useStore(useWorkspace().portfolio).backup.lastBackupAt !== null, nextUntilDone: SKIP },
  { title: 'Load statements from email automatically', why: 'For IG Australia, with your own paid Claude account. Otherwise skip it.', minutes: '10 min', intro: 'Optional. You can do it later from Settings.', Body: EmailStatementsStep, useIsDone: () => useStore(useWorkspace().choices).loadsStatements, nextUntilDone: 'Finish without it' },
];

const RESTORE_STEP = STEPS.findIndex((step) => step.Body === StartStep);

/** One step per screen. Every step can be skipped, and closing the app loses nothing. */
export function SetupGuide({ step }: { step: number }) {
  const { setSetupStep, leaveSetup, finishSetup, backups } = useApp();
  const index = Math.min(step, STEPS.length - 1);
  // It opens on the overview the first time. After that, the user comes back to the step they were on.
  const [isOverview, setIsOverview] = useState(step === 0);
  // Steps already seen stay in the page, hidden, so going back finds a half-filled form as it was left.
  const [seen, setSeen] = useState<ReadonlySet<number>>(new Set([index]));
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    top.current?.scrollIntoView();
  }, [index, isOverview]);

  function show(position: number): void {
    setSeen(new Set([...seen, position]));
    setSetupStep(position);
    setIsOverview(false);
  }

  /** One step on or back. Restoring sets the passphrase, so nobody is then asked to choose one. */
  function move(by: 1 | -1): void {
    const to = index + by;
    const isPassphraseDone = STEPS[to]?.Body === PassphraseStep && backups.hasPassphrase.get();
    show(isPassphraseDone && (by === 1 || !seen.has(to)) ? to + by : to);
  }

  function finish(): void {
    finishSetup();
    go({ screen: 'home' });
  }

  /** Home then has a button that comes back here. */
  function leave(): void {
    leaveSetup(index);
    go({ screen: 'home' });
  }

  return (
    <div ref={top} className={styles.guide}>
      {isOverview && <Overview now={index} onShow={show} onLeave={leave} />}
      <div hidden={isOverview}>
        <div className={styles.progress} role="progressbar" aria-label="Setup" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={index + 1}>
          {STEPS.map((each, position) => <i key={each.title} data-state={position < index ? 'past' : position === index ? 'now' : 'ahead'} />)}
        </div>
        {STEPS.map((each, position) => (position === index || seen.has(position)) && (
          <div key={each.title} hidden={position !== index}>
            <StepScreen step={each} position={position} onMove={move} onFinish={finish} onLeave={leave} onOverview={() => setIsOverview(true)} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Every step at a glance, so nobody starts without knowing what is coming. */
function Overview({ now, onShow, onLeave }: { now: number; onShow(position: number): void; onLeave(): void }) {
  const isStarted = now > 0;
  return (
    <>
      <ScreenHeader title={isStarted ? 'All the steps' : 'Welcome to Muz Portfolio'} subtitle={isStarted ? 'Tap one to go to it.' : 'Look around first, or set it up now.'} />
      <Note>Live prices, gains and your total in Australian dollars, with no ads and no tracking. You can skip any step, stop whenever you like, and come back to it.</Note>
      {!isStarted && <WelcomeChoices onShow={onShow} />}
      {!isStarted && <SectionTitle title="What setup covers" note={`${STEPS.length} steps, 15 to 30 min`} />}
      <ol className={styles.overview}>
        {STEPS.map((step, position) => <OverviewRow key={step.title} step={step} position={position} isNow={isStarted && position === now} onShow={onShow} />)}
      </ol>
      <Actions>
        {isStarted && <Button onClick={() => onShow(now)}>Back to step {now + 1}</Button>}
        <Button look="link" onClick={onLeave}>Do it later</Button>
      </Actions>
      {!isStarted && <Note><OwnRiskLine /></Note>}
    </>
  );
}

/** The first thing a new user sees, so the demo is as easy to find as setting up. */
function WelcomeChoices({ onShow }: { onShow(position: number): void }) {
  const app = useApp();
  // Restored data belongs in the icon's own copy of the app, so a browser is sent to add the icon first.
  const restoreFrom = installStepsHere().length > 0 ? 0 : RESTORE_STEP;
  return (
    <div className={styles.choices}>
      <button type="button" data-choice="demo" onClick={() => void app.enterDemo()}>
        <Icon name="play" size={28} /><span><strong>Try the demo</strong>See how it works with made-up data</span>
      </button>
      <button type="button" data-choice="setup" onClick={() => onShow(0)}>
        <Icon name="guide" size={28} /><span><strong>Set up</strong>Use it for your own portfolio</span>
      </button>
      <button type="button" onClick={() => onShow(restoreFrom)}>
        <Icon name="file" size={28} /><span><strong>Restore</strong>From a backup or your other device</span>
      </button>
    </div>
  );
}

function OverviewRow({ step, position, isNow, onShow }: { step: Step; position: number; isNow: boolean; onShow(position: number): void }) {
  const isDone = step.useIsDone();
  return (
    <li>
      <button type="button" aria-current={isNow ? 'step' : undefined} onClick={() => onShow(position)}>
        <span className={styles.number} data-done={isDone}>{isDone ? <Icon name="tick" size={18} weight={3} /> : position + 1}</span>
        <span className={styles.what}><strong>{step.title}</strong><span>{step.why}</span></span>
        <span className={styles.time}>{isDone ? 'Done' : step.minutes}</span>
      </button>
    </li>
  );
}

/** One component instance per step, so the hooks in `useIsDone` never change order. */
function StepScreen({ step, position, onMove, onFinish, onLeave, onOverview }: { step: Step; position: number; onMove(by: 1 | -1): void; onFinish(): void; onLeave(): void; onOverview(): void }) {
  const { title, intro, Body, useIsDone, saysWhenDone, nextUntilDone } = step;
  const isDone = useIsDone();
  const [isInTask, setIsInTask] = useState(false);
  const isLast = position === STEPS.length - 1;
  const next = () => (isLast ? onFinish() : onMove(1));
  const back = position > 0 ? () => onMove(-1) : undefined;
  const isNextMain = isDone || !nextUntilDone;

  return (
    <>
      <ScreenHeader title={title} subtitle={`Step ${position + 1} of ${STEPS.length}. ${intro}`} onBack={isInTask ? () => setIsInTask(false) : back} />
      {isDone && !isInTask && !saysWhenDone && <div style={{ padding: '0 16px 8px' }}><Message tone="good">Done. You can change it here or go on.</Message></div>}
      <Body next={next} isInTask={isInTask} setIsInTask={setIsInTask} />
      {!isInTask && <Actions>
        <Button look="link" onClick={onOverview}>See all the steps</Button>
        {!isLast && <Button look="link" onClick={onLeave}>Do the rest later</Button>}
      </Actions>}
      {!isInTask && <MainAction>
        {back && <Button look="raised" onClick={back}>Back</Button>}
        <Button look={isNextMain ? 'primary' : 'raised'} onClick={next}>{isNextMain ? (isLast ? 'Finish' : 'Next') : nextUntilDone}</Button>
      </MainAction>}
    </>
  );
}

function useHasData(): boolean {
  const { trades, cashEntries } = usePortfolio();
  return trades.length + cashEntries.length > 0;
}

function useHasPassphrase(): boolean {
  return useStore(useApp().backups.hasPassphrase);
}

function InstallStep() {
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

function StartStep({ next, isInTask: isRestoring, setIsInTask: setIsRestoring }: StepProps) {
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
function FirstBackupStep() {
  const { isOffered } = useApp().drive;
  return (
    <>
      {isOffered && <><SectionTitle title="Google Drive" note="Backs up by itself" /><DriveSteps isInGuide /><SectionTitle title="Or to a file" /></>}
      <BackupSteps />
    </>
  );
}

function PassphraseStep() {
  if (!useHasPassphrase()) return <PassphraseForm />;
  return (
    <Stack>
      <Message tone="good"><strong style={{ display: 'block', fontSize: 20 }}>Passphrase set ✓</strong>It will lock every backup from this device. To change it later, go to Settings, then Back up.</Message>
    </Stack>
  );
}
