import { useState, type FormEvent } from 'react';
import { ProviderError, type KeyName } from '../../services';
import { Actions, Button, Field, Message, Note, Stack } from '../../ui';
import { CopyButton } from '../CopyButton';
import { useApp, useStore } from '../hooks';

const KEYS: Record<KeyName, { provider: string; signUp: string; gives: string; without: string; learns: string }> = {
  finnhub: {
    provider: 'Finnhub',
    signUp: 'https://finnhub.io/register',
    gives: 'Live US stock prices. Without it, only crypto is live.',
    without: 'US stocks will stop getting live prices.',
    learns: 'Finnhub sees the email you sign up with, your internet address and the tickers you follow. Never how many you hold or what you paid.',
  },
  twelveData: {
    provider: 'Twelve Data',
    signUp: 'https://twelvedata.com/register',
    gives: 'Fills your charts and keeps the exchange rate live. Without it there are no charts, and the rate updates once a day.',
    without: 'Charts will stop updating, and the exchange rate will update only once a day.',
    learns: 'Twelve Data sees the email you sign up with, your internet address and the tickers you follow. Never how many you hold or what you paid.',
  },
  modelingPrep: {
    provider: 'Financial Modeling Prep',
    signUp: 'https://site.financialmodelingprep.com/register',
    gives: 'Only for Indicators, such as the S&P 500. The free plan has some of the main market indexes, with one level a day in their graphs.',
    without: 'Indicators will stop updating.',
    learns: 'Financial Modeling Prep sees the email you sign up with, your internet address and the indexes you follow. Nothing about your stocks.',
  },
};

const PROBLEMS: Record<ProviderError['reason'], string> = {
  'key-refused': 'That key didn’t work. Check it was copied in full.',
  'too-many-requests': 'The free limit is used up for now. Wait a minute, then try again.',
  unreachable: 'Couldn’t reach them. Check your connection and try again.',
  'not-covered': 'That key works, but its plan is missing something the app needs.',
};

/** One price key: where to get it, what it's for, and a test before it is saved. Stays put after a pass, to show it. */
export function KeyForm({ name }: { name: KeyName }) {
  const app = useApp();
  const isSaved = useStore(app.keys)[name];
  const [key, setKey] = useState('');
  const [problem, setProblem] = useState<string>();
  const [stage, setStage] = useState<'resting' | 'testing' | 'passed' | 'replacing'>('resting');
  const { provider, signUp, gives, without, learns } = KEYS[name];
  const isTesting = stage === 'testing';
  const [isRemoving, setIsRemoving] = useState(false);

  async function test(event: FormEvent): Promise<void> {
    event.preventDefault();
    setStage('testing');
    setProblem(undefined);
    try {
      await app.saveKey(name, key);
      setKey('');
      setStage('passed');
    } catch (error) {
      setProblem(error instanceof ProviderError ? PROBLEMS[error.reason] : 'The key could not be saved.');
      setStage('replacing');
    }
  }

  if (isSaved && (stage === 'resting' || stage === 'passed')) {
    return (
      <>
        <Stack>
          <Message tone="good">
            <strong style={{ display: 'block', fontSize: 20 }}>{stage === 'passed' ? 'Key works ✓' : `${provider} key saved ✓`}</strong>
            {stage === 'passed' ? `${provider} accepted it, and it’s saved on this device.` : 'It worked when it was saved on this device.'}
          </Message>
        </Stack>
        <Actions>
          <Button look="link" onClick={() => setStage('replacing')}>Use a different key</Button>
          {isRemoving ? (
            <>
              <Message tone="warning">{without} This can’t be undone, and the key isn’t in your backups. To use it again, copy it from {provider}’s website.</Message>
              <Button look="danger" onClick={() => { setIsRemoving(false); void app.removeKey(name); }}>Remove it</Button>
              <Button look="link" onClick={() => setIsRemoving(false)}>Keep it</Button>
            </>
          ) : <Button look="danger" onClick={() => setIsRemoving(true)}>Remove this key</Button>}
        </Actions>
      </>
    );
  }

  return (
    <form onSubmit={(event) => void test(event)} autoComplete="off">
      <Stack>
        <p>{gives}</p>
        <ol style={{ margin: 0, paddingLeft: 22, lineHeight: 2 }}>
          <li><a href={signUp} target="_blank" rel="noopener noreferrer">Open the {provider} sign-up page</a></li>
          <li>Sign up for the free plan and copy your key</li>
          <li>Paste it here</li>
        </ol>
        <p>You can sign up here with an email address. To sign up with Google, open the link in Safari or Chrome itself, because Google can refuse it here.</p>
        <CopyButton text={signUp} label="Copy the link" fallback={<>Copying was refused. The link is {signUp}</>} />
        <Field
          label={`${provider} key`} autoCapitalize="none" value={key} problem={problem} readOnly={isTesting}
          onChange={(event) => { setKey(event.target.value); setProblem(undefined); }}
        />
        {isTesting && <Message tone="plain">Testing your key with {provider}…</Message>}
      </Stack>
      <Actions>
        <Button type="submit" disabled={isTesting || key.trim() === ''}>{isTesting ? 'Testing…' : 'Test and save'}</Button>
        {isSaved && !isTesting && <Button look="link" onClick={() => { setStage('resting'); setProblem(undefined); }}>Keep the key I have</Button>}
      </Actions>
      <Note>{learns}</Note>
    </form>
  );
}
