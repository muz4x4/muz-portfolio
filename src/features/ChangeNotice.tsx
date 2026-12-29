import { useEffect, useState, type PointerEvent, type ReactNode } from 'react';
import type { Steps } from '../services';
import { Icon, IconButton } from '../ui';
import { describeStep } from './describeStep';
import { useApp, usePortfolio, useRouteScreen, useStore, useWorkspace } from './hooks';
import styles from './Notices.module.css';
import { go } from './router';

const SHOWN_FOR = 8_000;
/** How far a finger must drag it, in pixels, to put it away. */
const SWIPE = 60;

type Shown = 'done' | 'undone' | null;

/** Says what the user just changed, with Undo, at the bottom of whichever screen is open. It leaves by itself. */
export function ChangeNotice() {
  const app = useApp();
  const { portfolio: store } = useWorkspace();
  const portfolio = usePortfolio();
  const steps = useStore(store.steps);
  const loaded = useStore(app.statements.notice);
  const isHidden = useStore(app.areAmountsHidden);
  const [seen, setSeen] = useState(steps);
  const [shown, setShown] = useState<Shown>(null);
  /** The first few say where the rest are. Decided as each one appears, so the words don't change under the reader. */
  const [hasHint, setHasHint] = useState(false);
  const screen = useRouteScreen();

  if (steps !== seen) {
    setSeen(steps);
    setShown(whatHappened(seen, steps));
    setHasHint(app.needsUndoHint());
  }
  // The list itself shows every change, and a loaded statement has a notice with an Undo of its own.
  const isElsewhere = screen === 'changes' || (loaded?.kind === 'loaded' && loaded.canUndo);
  const step = shown === 'done' ? steps.past.at(-1) : steps.undone.at(-1);
  const isVisible = shown !== null && step !== undefined && !isElsewhere;

  useEffect(() => {
    if (!isVisible) return;
    app.noteUndoHint();
    const timer = setTimeout(() => setShown(null), SHOWN_FOR);
    return () => clearTimeout(timer);
  }, [isVisible, steps, app]);

  if (!isVisible) return null;
  const text = shown === 'done' ? describeStep(step.portfolio, portfolio, isHidden) : `Undone. ${describeStep(portfolio, step.portfolio, isHidden)}`;
  return (
    <div className={styles.change} role="status">
      <SwipeAway onSwipe={() => setShown(null)}>
        <button type="button" className={styles.noticeText} onClick={() => go({ screen: 'changes' })}>
          <Icon name={shown === 'done' ? 'tick' : 'undo'} />
          <span><strong>{text}</strong>{hasHint && 'See all in Settings, Changes'}</span>
        </button>
        <button type="button" className={styles.undo} onClick={() => void (shown === 'done' ? store.undo() : store.redo())}>{shown === 'done' ? 'Undo' : 'Redo'}</button>
        <IconButton icon="close" label="Dismiss" onClick={() => setShown(null)} />
      </SwipeAway>
    </div>
  );
}

/** Null when the steps were cleared, such as by a restore or another device's changes. */
function whatHappened(before: Steps, now: Steps): Shown {
  if (now.undone.length > before.undone.length) return 'undone';
  return now.past.length > 0 && now.past.at(-1) !== before.past.at(-1) ? 'done' : null;
}

function SwipeAway({ onSwipe, children }: { onSwipe(): void; children: ReactNode }) {
  const [start, setStart] = useState<{ x: number; y: number } | null>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  function move({ clientX, clientY }: PointerEvent): void {
    // Only sideways or down, the two ways off the screen.
    if (start) setOffset({ x: clientX - start.x, y: Math.max(0, clientY - start.y) });
  }
  function end(): void {
    setStart(null);
    if (Math.abs(offset.x) > SWIPE || offset.y > SWIPE / 2) onSwipe();
    else setOffset({ x: 0, y: 0 });
  }
  return (
    <div
      className={styles.notice} style={{ touchAction: 'none', transform: `translate(${offset.x}px, ${offset.y}px)` }}
      onPointerDown={({ clientX, clientY }) => setStart({ x: clientX, y: clientY })} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
    >
      {children}
    </div>
  );
}
