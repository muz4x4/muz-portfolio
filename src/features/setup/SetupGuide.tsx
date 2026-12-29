import { useEffect, useRef, useState } from 'react';
import { Actions, Button, MainAction, Message, ScreenHeader } from '../../ui';
import { useApp } from '../hooks';
import { go } from '../router';
import styles from './setup.module.css';
import { Overview } from './SetupOverview';
import { PassphraseStep } from './stepBodies';
import { STEPS, type Step } from './steps';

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
