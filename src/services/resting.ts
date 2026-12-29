import type { Store } from './store';
import type { Workspace } from './workspace';

/** Screens where a reload loses nothing, unless a box on them has been filled in. */
const RESTFUL = /^(#\/?(home|stock\/.*|trades\/.*|graph\/.*|cash|money|ig-check|settings|drive)?)?$/;
/** A question, a running job, or a box being typed in. A password box may stand beside words not yet saved elsewhere. */
const HALF_DONE = '[role="alertdialog"], [aria-busy="true"], input:focus, textarea:focus, input[name="password"]';

/** Whether the page could close and reopen by itself without the user losing anything, not even Undo. */
export function isResting(workspace: Store<Workspace>, real: Workspace['portfolio'], setupStep: Store<number | 'done'>): boolean {
  const { past, undone } = real.steps.get();
  return workspace.get().mode === 'real' && setupStep.get() === 'done' && RESTFUL.test(location.hash)
    && real.saveProblem.get() === null && past.length + undone.length === 0
    && document.querySelector(HALF_DONE) === null && !isAnythingTyped();
}

function isAnythingTyped(): boolean {
  return [...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input:not([type="checkbox"]), textarea')].some(({ value }) => value !== '');
}
