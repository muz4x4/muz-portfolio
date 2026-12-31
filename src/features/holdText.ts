import type { Hold } from '../services';
import type { Route } from './router';

const ON_SCREEN: Partial<Record<Route['screen'], string>> = {
  trade: 'Save this trade, or leave the screen, to finish updating.',
  'edit-trade': 'Save this trade, or leave the screen, to finish updating.',
  'add-movement': 'Save this entry, or leave the screen, to finish updating.',
  'edit-movement': 'Save this entry, or leave the screen, to finish updating.',
  'load-files': 'Finish loading, or leave the screen, to finish updating.',
  'statement-inbox': 'Finish loading this statement, or leave the screen, to finish updating.',
  'loaded-statements': 'Tap Done once you’ve read this, to finish updating.',
  backup: 'Finish your backup, or leave the screen, to finish updating.',
  restore: 'Finish restoring, or leave the screen, to finish updating.',
  ticker: 'Close the ticker to finish updating.',
};

/** Tells the user what to finish so that a new version can take over. Null when there is nothing they can do about it. */
export function describeHold(hold: Hold | null, screen: Route['screen']): string | null {
  if (hold === null || hold === 'moment') return null;
  if (hold === 'undo') return 'You can still undo your last change. Updating keeps the change, but ends undo.';
  if (hold === 'typing') return 'Something typed here isn’t saved yet. Save it to finish updating.';
  if (hold === 'unsaved') return 'Your last change couldn’t be saved.';
  return ON_SCREEN[screen] ?? 'Finish what’s open, or leave the screen, to finish updating.';
}

/** Whether updating now could lose what the user has begun. */
export function couldLoseWork(hold: Hold | null, screen: Route['screen']): boolean {
  return hold === 'typing' || (hold === 'screen' && screen !== 'loaded-statements' && screen !== 'backup');
}
