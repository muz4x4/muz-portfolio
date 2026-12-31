import { useEffect, useRef, useState } from 'react';
import type { Hold } from '../services';
import { Button, Dialog, Message } from '../ui';
import { couldLoseWork, describeHold } from './holdText';
import { useApp, useNow, useRouteScreen, useStore } from './hooks';
import type { Route } from './router';

/** After Later, only the message on Home stays for this long. */
const ASK_AGAIN_AFTER = 60 * 60_000;
const LOOK_EVERY = 1_000;

/**
 * Tells the user that an update is waiting for them, over whatever screen is open, because only Home said so and it is
 * easy to miss (owner, 1 January 2027). It comes only once they have paused, so never in the middle of a word, and
 * never over another question. Not over the ticker, which is left on to be read from across a room.
 */
export function HeldUpdate() {
  const { updates, whatHolds, drive } = useApp();
  const { stage } = useStore(updates.state);
  const screen = useRouteScreen();
  /** Kept as it was when the question came up, because the question itself takes the user out of the box. */
  const [asked, setAsked] = useState<{ hold: Hold; screen: Route['screen'] } | null>(null);
  const [isSwitching, setIsSwitching] = useState(false);
  const laterUntil = useRef(0);
  useNow(LOOK_EVERY);

  useEffect(() => {
    if (stage !== 'ready' || asked) return;
    const timer = setInterval(() => {
      if (document.hidden || screen === 'ticker' || !updates.isQuiet() || Date.now() < laterUntil.current) return;
      const hold = whatHolds();
      // A change that couldn't be saved has its own message, and updating would lose it.
      if (hold === null || hold === 'moment' || hold === 'unsaved' || document.querySelector('[role="alertdialog"]')) return;
      setAsked({ hold, screen });
    }, LOOK_EVERY);
    return () => clearInterval(timer);
  }, [stage, asked, screen, updates, whatHolds]);

  if (!asked || stage !== 'ready') return null;
  const isBusy = drive.isWorking();
  const isRisky = couldLoseWork(asked.hold, asked.screen);
  const later = () => {
    laterUntil.current = Date.now() + ASK_AGAIN_AFTER;
    setAsked(null);
  };
  const update = () => {
    setIsSwitching(true);
    updates.switchNow();
  };
  const updateNow = (
    <Button look={isRisky ? 'link' : 'primary'} disabled={isBusy || isSwitching} onClick={update}>
      {isSwitching ? 'Updating…' : isRisky ? 'Update now without saving' : 'Update now'}
    </Button>
  );
  return (
    <Dialog mayClose label="New version waiting">
      <h2 style={{ fontSize: 24 }}>New version waiting</h2>
      <p style={{ margin: '8px 0 14px', lineHeight: 1.4 }}>{describeHold(asked.hold, asked.screen)}</p>
      {isBusy && <div style={{ marginBottom: 10 }}><Message tone="warning">A sync or backup is running. You can update as soon as it finishes.</Message></div>}
      {isRisky && !isSwitching && <Button onClick={later}>Go back to it</Button>}
      {updateNow}
      {!isRisky && !isSwitching && <Button look="link" onClick={later}>Later</Button>}
    </Dialog>
  );
}
