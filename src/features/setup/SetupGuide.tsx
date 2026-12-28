import { useState, type ReactNode } from 'react';
import { buildPosition, latestCash, parseAmount, setCash } from '../../domain';
import { Actions, Button, Field, formatMoney, formatUnits, Message, Note, Row, ScreenHeader, SectionTitle, Stack } from '../../ui';
import { BackupSteps } from '../backups/BackupScreen';
import { PassphraseForm } from '../backups/PassphraseForm';
import { RestoreSteps } from '../backups/RestoreScreen';
import { useApp, usePortfolio, useStore, useWorkspace } from '../hooks';
import { go } from '../router';
import { KeyForm } from '../settings/KeyForm';
import { TermsLink } from '../TermsLink';
import { emptyEntry, TradeForm } from '../trade/TradeForm';
import { WatchlistEditor } from '../watchlist/WatchlistScreen';
import styles from './setup.module.css';

interface StepProps {
  next(): void;
}

interface Step {
  title: string;
  intro: string;
  Body(props: StepProps): ReactNode;
  /** Shown as already ticked, so nothing is asked for twice. */
  useIsDone(): boolean;
}

const STEPS: Step[] = [
  { title: 'Put it on your Home Screen', intro: 'Do this first. Anything you enter in the browser may not carry over.', Body: HomeScreenStep, useIsDone: () => !isIphoneBrowser() },
  { title: 'New here, or restoring?', intro: 'Restoring brings back everything except your price keys.', Body: StartStep, useIsDone: useHasData },
  { title: 'Live US prices', intro: 'A free Finnhub key.', Body: ({ next }) => <KeyForm name="finnhub" onDone={next} />, useIsDone: () => useStore(useApp().keys).finnhub },
  { title: 'History and exchange rate', intro: 'A free Twelve Data key.', Body: ({ next }) => <KeyForm name="twelveData" onDone={next} />, useIsDone: () => useStore(useApp().keys).twelveData },
  { title: 'Choose a passphrase', intro: 'It locks your backups.', Body: PassphraseStep, useIsDone: () => useStore(useApp().backups.hasPassphrase) },
  { title: 'Your stocks and cash', intro: 'Add what you hold today. Past trades can come later.', Body: StocksStep, useIsDone: useHasData },
  { title: 'Watchlist', intro: 'Prices you’d like to follow but don’t hold.', Body: WatchlistEditor, useIsDone: () => usePortfolio().watchlist.length > 0 },
  { title: 'Make your first backup', intro: 'Then you’re ready to go.', Body: BackupStep, useIsDone: () => useStore(useWorkspace().portfolio).backup.lastBackupAt !== null },
];

/** One step per screen. Every step can be skipped, and closing the app loses nothing. */
export function SetupGuide({ step }: { step: number }) {
  const { setSetupStep } = useApp();
  const index = Math.min(step, STEPS.length - 1);
  const current = STEPS[index] as Step;
  const isLast = index === STEPS.length - 1;
  const { Body } = current;

  function finish(): void {
    setSetupStep('done');
    go({ screen: 'home' });
  }
  const next = () => (isLast ? finish() : setSetupStep(index + 1));

  return (
    <div className={styles.guide} key={index}>
      <div className={styles.progress} role="progressbar" aria-label="Setup" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={index + 1}>
        {STEPS.map((each, position) => <i key={each.title} data-state={position < index ? 'past' : position === index ? 'now' : 'ahead'} />)}
      </div>
      <ScreenHeader title={current.title} subtitle={`Step ${index + 1} of ${STEPS.length}. ${current.intro}`} onBack={index > 0 ? () => setSetupStep(index - 1) : undefined} />
      <DoneTick step={current} />
      <Body next={next} />
      <Actions>
        <Button look="raised" onClick={next}>{isLast ? 'Finish' : 'Next'}</Button>
        {!isLast && <Button look="link" onClick={finish}>Do the rest later, from Settings</Button>}
      </Actions>
      {index === 0 && <Note>Use at your own risk. <TermsLink>Terms</TermsLink></Note>}
    </div>
  );
}

function DoneTick({ step }: { step: Step }) {
  // Each step has its own component instance (see `key` above), so its hooks never change order.
  const isDone = step.useIsDone();
  return isDone ? <div style={{ padding: '0 16px 8px' }}><Message tone="good">Done. You can change it here or go on.</Message></div> : null;
}

function useHasData(): boolean {
  const { trades, cashEntries } = usePortfolio();
  return trades.length + cashEntries.length > 0;
}

/** True in a browser tab on an iPhone or iPad, and false once opened from the Home Screen. */
function isIphoneBrowser(): boolean {
  return 'standalone' in navigator && navigator.standalone === false;
}

function HomeScreenStep() {
  if (!isIphoneBrowser()) return <Note>You’ve opened it from your Home Screen, or this device doesn’t need it.</Note>;
  return (
    <Stack>
      <ol style={{ margin: 0, paddingLeft: 22, fontSize: 17, lineHeight: 2.1 }}>
        <li>Open this page in Safari</li>
        <li>Tap the Share button</li>
        <li>Tap Add to Home Screen</li>
        <li>Open the app from its new icon, and carry on there</li>
      </ol>
    </Stack>
  );
}

function StartStep({ next }: StepProps) {
  const app = useApp();
  const [isRestoring, setIsRestoring] = useState(false);
  if (isRestoring) return <RestoreSteps onRestored={next} />;
  return (
    <>
      <Row icon="guide" title="I’m new" detail="Set up from scratch" onClick={next} />
      <Row icon="play" title="Look around first" detail="Opens the demo, with made-up data" onClick={() => void app.enterDemo()} />
      <Row icon="file" title="Restore from a file" detail="iCloud Drive or this device" onClick={() => setIsRestoring(true)} />
    </>
  );
}

function PassphraseStep({ next }: StepProps) {
  const hasPassphrase = useStore(useApp().backups.hasPassphrase);
  return hasPassphrase ? <Note>To change it, go to Settings, Backup.</Note> : <PassphraseForm onDone={next} />;
}

function StocksStep() {
  const { portfolio: store } = useWorkspace();
  const portfolio = usePortfolio();
  const [added, setAdded] = useState(0);
  const [isAdding, setIsAdding] = useState(false);
  const [cash, setCashText] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [cashProblem, setCashProblem] = useState<string>();
  const held = Object.values(portfolio.instruments).flatMap((instrument) => {
    const { units } = buildPosition(portfolio.trades.filter((trade) => trade.instrumentId === instrument.id));
    return units > 0 ? [{ instrument, units }] : [];
  });
  const currentCash = latestCash(portfolio);

  /** Runs on leaving the field too, so tapping Next can't lose what was typed. */
  async function saveCash(): Promise<void> {
    if (cash.trim() === '') return;
    const balance = parseAmount(cash);
    if (balance === null) return setCashProblem('Enter an amount, such as 25,000.');
    if (await store.edit((data) => setCash(data, { id: crypto.randomUUID(), balance, enteredAt: Date.now(), note: null }))) return;
    setCashText('');
    setCashProblem(undefined);
  }

  return (
    <>
      <SectionTitle title="Stocks" note={`${held.length} added`} />
      {held.map(({ instrument, units }) => <Row key={instrument.id} title={instrument.symbol} detail={instrument.name} end={<strong>{formatUnits(units)}</strong>} />)}
      {isAdding ? (
        <>
          <TradeForm
            key={added} instrument={null} canChangeInstrument entry={emptyEntry('opening')} submitText="Add this stock"
            onSubmit={(instrument, values) => {
              void store.saveTrade(instrument, { ...values, id: crypto.randomUUID(), instrumentId: instrument.id, enteredAt: Date.now() }).then((refused) => {
                setProblem(refused);
                if (!refused) {
                  setAdded(added + 1);
                  setIsAdding(false);
                }
              });
            }}
          />
          {problem && <div style={{ padding: '0 16px' }}><Message tone="problem">{problem}</Message></div>}
        </>
      ) : <Actions><Button look="plain" onClick={() => setIsAdding(true)}>Add a stock</Button></Actions>}
      <SectionTitle title="Cash" note={currentCash ? formatMoney(currentCash.balance) : 'Not set'} />
      <Stack>
        <Field label="Cash in your portfolio, A$" inputMode="decimal" value={cash} problem={cashProblem} onChange={(event) => setCashText(event.target.value)} onBlur={() => void saveCash()} />
        <Button look="plain" onClick={() => void saveCash()}>Save cash</Button>
      </Stack>
    </>
  );
}

function BackupStep({ next }: StepProps) {
  return <BackupSteps onSaved={next} />;
}
