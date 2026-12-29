import { Actions, Button, Icon, Note, ScreenHeader, SectionTitle } from '../../ui';
import { useApp } from '../hooks';
import { OwnRiskLine } from '../OwnRiskLine';
import { installStepsHere } from './installSteps';
import styles from './setup.module.css';
import { RESTORE_STEP, STEPS, type Step } from './steps';

/** Every step at a glance, so nobody starts without knowing what is coming. */
export function Overview({ now, onShow, onLeave }: { now: number; onShow(position: number): void; onLeave(): void }) {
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
