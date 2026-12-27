import { useState, type FormEvent } from 'react';
import { ProviderError, type KeyName } from '../../services';
import { Actions, Button, Field, Message, Note, Stack } from '../../ui';
import { useApp, useStore } from '../hooks';

const KEYS: Record<KeyName, { provider: string; signUp: string; gives: string; learns: string }> = {
  finnhub: {
    provider: 'Finnhub',
    signUp: 'https://finnhub.io/register',
    gives: 'Live US stock prices. Without it, only crypto is live.',
    learns: 'Finnhub sees the email you sign up with, your internet address and the tickers you follow. Never how many you hold or what you paid.',
  },
  twelveData: {
    provider: 'Twelve Data',
    signUp: 'https://twelvedata.com/register',
    gives: 'Fills your charts and keeps the exchange rate live. Without it there are no charts, and the rate updates once a day.',
    learns: 'Twelve Data sees the email you sign up with, your internet address and the tickers you follow. Never how many you hold or what you paid.',
  },
};

const PROBLEMS: Record<ProviderError['reason'], string> = {
  'key-refused': 'That key didn’t work. Check it was copied in full.',
  'too-many-requests': 'The free limit is used up for now. Wait a minute, then try again.',
  unreachable: 'Couldn’t reach them. Check your connection and try again.',
  'not-covered': 'That key works, but its plan is missing something the app needs.',
};

/** One price key: where to get it, what it's for, and a test before it is saved. */
export function KeyForm({ name, onDone }: { name: KeyName; onDone?: () => void }) {
  const app = useApp();
  const isSaved = useStore(app.keys)[name];
  const [key, setKey] = useState('');
  const [problem, setProblem] = useState<string>();
  const [isTesting, setIsTesting] = useState(false);
  const { provider, signUp, gives, learns } = KEYS[name];

  async function test(event: FormEvent): Promise<void> {
    event.preventDefault();
    setIsTesting(true);
    try {
      await app.saveKey(name, key);
      setKey('');
      setProblem(undefined);
      onDone?.();
    } catch (error) {
      setProblem(error instanceof ProviderError ? PROBLEMS[error.reason] : 'The key could not be saved.');
    } finally {
      setIsTesting(false);
    }
  }

  return (
    <form onSubmit={(event) => void test(event)}>
      <Stack>
        <p>{gives}</p>
        {isSaved && <Message tone="good">A {provider} key is saved on this device and has worked.</Message>}
        <ol style={{ margin: 0, paddingLeft: 22, lineHeight: 2 }}>
          <li><a href={signUp} target="_blank" rel="noopener noreferrer">Open the {provider} sign-up page</a></li>
          <li>Sign up for the free plan and copy your key</li>
          <li>Paste it here</li>
        </ol>
        <Field label={`${provider} key`} type="password" value={key} problem={problem} onChange={(event) => { setKey(event.target.value); setProblem(undefined); }} />
      </Stack>
      <Actions>
        <Button type="submit" disabled={isTesting || key.trim() === ''}>{isTesting ? 'Testing…' : 'Test and save'}</Button>
        {isSaved && <Button look="danger" onClick={() => void app.removeKey(name)}>Remove this key</Button>}
      </Actions>
      <Note>{learns}</Note>
    </form>
  );
}
