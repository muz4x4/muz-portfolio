import { useState } from 'react';
import { Button, Message } from '../../ui';
import { useApp } from '../hooks';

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
