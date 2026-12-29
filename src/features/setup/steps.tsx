import type { ReactNode } from 'react';
import { EmailStatementsStep } from '../drive/EmailSteps';
import { useApp, usePortfolio, useStore, useWorkspace } from '../hooks';
import { KeyForm } from '../settings/KeyForm';
import { WatchlistEditor } from '../watchlist/WatchlistScreen';
import { installStepsHere } from './installSteps';
import { FirstBackupStep, InstallStep, PassphraseStep, StartStep, useHasData, useHasPassphrase, type StepProps } from './stepBodies';
import { StocksStep } from './StocksStep';

export interface Step {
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

export const STEPS: Step[] = [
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

export const RESTORE_STEP = STEPS.findIndex((step) => step.Body === StartStep);
