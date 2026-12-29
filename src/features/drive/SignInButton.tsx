import { useState } from 'react';
import { Actions, Button, Message, Note, Stack } from '../../ui';
import { useApp, useStore } from '../hooks';
import { go } from '../router';

/** Goes to Google's own page, which comes back to the screen it left. */
export function SignInButton({ text }: { text: string }) {
  const { drive } = useApp();
  const [stage, setStage] = useState<'ready' | 'leaving' | 'unreachable'>('ready');

  async function signIn(): Promise<void> {
    setStage('leaving');
    if (!(await drive.signIn())) setStage('unreachable');
  }

  return (
    <>
      <Button disabled={stage === 'leaving'} onClick={() => void signIn()}>{stage === 'leaving' ? 'Opening Google…' : text}</Button>
      {stage === 'unreachable' && <Message tone="problem">Google can’t be reached. Check your connection, then try again.</Message>}
    </>
  );
}

/** Whether Google wants the user to sign in again, so nothing in Drive can be reached until they do. */
export function useNeedsSignIn(): boolean {
  return useStore(useApp().drive.state).status === 'sign-in';
}

/** What stopped a request to Drive. A lapsed sign-in comes with the way to fix it, so every screen that uses Drive shows this. */
export function DriveProblem({ problem }: { problem: string | null }) {
  const { problem: reason } = useStore(useApp().drive.state);
  const needsSignIn = useNeedsSignIn();
  if (needsSignIn) {
    return (
      <Stack>
        <Message tone={reason ? 'problem' : 'warning'}>{reason ?? 'Google wants you to sign in again before the app can use your Drive.'}</Message>
        <SignInButton text="Sign in to Google" />
      </Stack>
    );
  }
  return problem && <Stack><Message tone="problem">{problem}</Message></Stack>;
}

/** For a screen that is no use until Google Drive is connected. */
export function NotConnected() {
  return (
    <>
      <Note>This needs Google Drive.</Note>
      <Actions><Button onClick={() => go({ screen: 'drive' })}>Connect Google Drive</Button></Actions>
    </>
  );
}
