import { Button, Dialog, Icon, Message } from '../../ui';
import { useApp, useNow, useRouteScreen, useStore, useWorkspace } from '../hooks';
import { SignInButton } from './SignInButton';

const LOOK_EVERY = 1_000;

/**
 * Asks for a new Google sign-in when only the user can give it, because until then nothing syncs and "Sign in" on
 * Home is easy to miss. It waits for a moment when leaving for Google would lose nothing, and lets a new version go first.
 */
export function SignInReminder() {
  const { drive, updates, whatHolds, isSignInPutOff, putOffSignIn } = useApp();
  const { mode } = useWorkspace();
  const { problem } = useStore(drive.state);
  const update = useStore(updates.state);
  const screen = useRouteScreen();
  useNow(LOOK_EVERY);

  const isUpdating = (update.stage === 'downloading' && !update.isSlow) || (update.stage === 'ready' && !update.isOverdue);
  // The Google Drive screen has the same button.
  if (mode === 'demo' || screen === 'drive' || isUpdating || !drive.needsUser() || isSignInPutOff() || whatHolds() !== null) return null;
  return (
    <Dialog mayClose label="Sign in to Google again">
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <Icon name="backup" size={30} weight={2.4} />
        <h2 style={{ fontSize: 24 }}>Sign in to Google again</h2>
      </div>
      <p style={{ margin: '14px 0 16px', fontSize: 16, lineHeight: 1.45 }}>
        Google has ended this device’s sign-in, so it isn’t syncing or backing up to Google Drive. Your data here is safe, and catches up once you sign in.
      </p>
      {problem && <div style={{ marginBottom: 12 }}><Message tone="problem">{problem}</Message></div>}
      <SignInButton text="Sign in to Google" />
      <Button look="link" onClick={putOffSignIn}>Not now, remind me tomorrow</Button>
    </Dialog>
  );
}
