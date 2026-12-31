import type { Store } from './store';
import type { Workspace } from './workspace';

/**
 * Screens that hold work a reload would lose, though no box shows it: a choice, a file, a step reached. The ticker
 * display is here because it may be left on, and a page that has just opened may not be allowed to keep the screen on.
 * Any other screen is safe unless something on it is half done. `resting.test.ts` asks about every new screen.
 */
const HOLDS_WORK = /^#\/?(trade|edit-trade\/.*|add-movement|edit-movement\/.*|load-files|loaded-statements|backup|restore|ticker\/.*)$/;
/** A question that wouldn't come back by itself, a running job, or a box being typed in. A password box may stand beside words not yet saved elsewhere. */
const HALF_DONE = '[role="alertdialog"]:not([data-may-close]), [aria-busy="true"], input[name="password"]';
/** Part of a screen that holds such work, on one that is otherwise safe. */
const PART_HOLDS_WORK = '[data-holds-work]';
/** Boxes that take typing. A slider isn't one: what it is moved to is saved at once. */
const BOXES = 'input:not([type="checkbox"], [type="range"])';
const FOCUSED = `${BOXES}:focus, textarea:focus`;

/** What keeps the page from closing and reopening by itself. `moment` passes without the user doing anything about it. */
export type Hold = 'undo' | 'typing' | 'screen' | 'unsaved' | 'moment';

/** Null when the page could close and reopen by itself without the user losing anything, not even Undo. */
export function whatHolds(workspace: Store<Workspace>, real: Workspace['portfolio'], setupStep: Store<number | 'done'>): Hold | null {
  const { past, undone } = real.steps.get();
  if (workspace.get().mode !== 'real' || setupStep.get() !== 'done') return 'moment';
  if (real.saveProblem.get() !== null) return 'unsaved';
  if (document.querySelector(HALF_DONE) !== null) return 'moment';
  if (document.querySelector(FOCUSED) !== null || isAnythingTyped()) return 'typing';
  if (HOLDS_WORK.test(location.hash) || document.querySelector(PART_HOLDS_WORK) !== null) return 'screen';
  return past.length + undone.length > 0 ? 'undo' : null;
}

type Box = HTMLInputElement | HTMLTextAreaElement;
/** What each box held before the user reached it, because many open with something in them already. */
const before = new WeakMap<Element, string>();

const isBox = (target: EventTarget | null): target is Box =>
  target instanceof HTMLTextAreaElement || (target instanceof HTMLInputElement && target.matches(BOXES));

/** Notes what boxes hold as the user reaches them. Call it once, before any screen shows. */
export function watchTyping(): void {
  document.addEventListener('focusin', ({ target }) => {
    if (isBox(target) && !before.has(target)) before.set(target, target.value);
  });
  // A password manager or a date picker can fill a box that was never reached.
  document.addEventListener('input', ({ target }) => {
    if (isBox(target) && !before.has(target)) before.set(target, '');
  }, { capture: true });
}

function isAnythingTyped(): boolean {
  return [...document.querySelectorAll<Box>(`${BOXES}, textarea`)].some((box) => before.has(box) && box.value !== before.get(box));
}
