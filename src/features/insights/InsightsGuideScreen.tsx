import { useEffect, useId, useState, type FormEvent } from 'react';
import { MOST_WISHES } from '../../services';
import { Button, Message, ScreenHeader } from '../../ui';
import { DriveProblem, NotConnected, useNeedsSignIn } from '../drive/SignInButton';
import { useApp, useStore, useWorkspace } from '../hooks';
import { goBack } from '../router';
import styles from './insights.module.css';

interface Props {
  read(): Promise<string>;
  save(text: string): Promise<void>;
  /** In the demo nothing goes to Drive. */
  isDemo?: boolean;
}

/** What the user wants in their insights, in their own words. Their assistant reads it before each run. */
export function InsightsGuideScreen() {
  const { insights, drive } = useApp();
  const { mode } = useWorkspace();
  const { stage } = useStore(drive.state);
  return (
    <>
      <ScreenHeader title="Guide my Insights" onBack={goBack} />
      {mode === 'demo' ? <Box isDemo read={readNothing} save={saveNothing} /> : stage === 'on' ? <Box read={insights.readWishes} save={insights.saveWishes} /> : <NotConnected />}
    </>
  );
}

const readNothing = async () => '';
const saveNothing = async () => undefined;

function Box({ read, save, isDemo = false }: Props) {
  const id = useId();
  const needsSignIn = useNeedsSignIn() && !isDemo;
  /** Null until it is known what was saved, so nothing already there is written over unseen. */
  const [saved, setSaved] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [work, setWork] = useState<'reading' | 'saving' | null>('reading');
  const [problem, setProblem] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    read()
      .then((words) => {
        if (!isCurrent) return;
        setSaved(words);
        setText(words);
      })
      .catch((error: unknown) => isCurrent && setProblem(wordsOf(error)))
      .finally(() => isCurrent && setWork(null));
    return () => {
      isCurrent = false;
    };
  }, [read, attempt]);

  async function keep(words: string): Promise<void> {
    setWork('saving');
    setProblem(null);
    setSaid(null);
    try {
      await save(words);
      setSaved(words.trim());
      setText(words.trim());
      setSaid(words.trim() === '' ? 'Back to the standard version, from the next one written.' : 'Saved ✓ The next one written will use it.');
    } catch (error) {
      setProblem(wordsOf(error));
    } finally {
      setWork(null);
    }
  }

  const isChanged = saved !== null && text.trim() !== saved;
  return (
    <form className={styles.wishes} aria-busy={work === 'saving'} onSubmit={(event: FormEvent) => { event.preventDefault(); void keep(text); }}>
      <label htmlFor={id}>Tell Claude what you want to read. Say what to cover, what to skip, and how long to make it. Leave it empty for the standard version.</label>
      <textarea
        id={id} rows={5} maxLength={MOST_WISHES} value={text} disabled={saved === null || work === 'saving'}
        placeholder={work === 'reading' ? 'Looking in your Drive…' : 'Such as: more on Bitcoin and chip makers, skip interest rates, and keep it to five lines.'}
        onChange={(event) => { setText(event.target.value); setSaid(null); }}
      />
      <p className={styles.quiet}>{isDemo ? 'In the demo, nothing is sent anywhere.' : 'It’s kept in a file in your Drive that isn’t locked, so don’t put anything private here.'}</p>
      <DriveProblem problem={problem} />
      <div role="status">{said && <Message tone="good">{said}</Message>}</div>
      {saved === null && work === null && !needsSignIn && <Button look="raised" onClick={() => { setProblem(null); setWork('reading'); setAttempt(attempt + 1); }}>Try again</Button>}
      {saved !== null && <Button type="submit" disabled={!isChanged || work !== null}>{work === 'saving' ? 'Saving…' : 'Save'}</Button>}
      {saved !== null && (saved !== '' || text !== '') && <Button look="link" disabled={work !== null} onClick={() => (saved === '' ? setText('') : void keep(''))}>Reset to the standard version</Button>}
    </form>
  );
}

const wordsOf = (error: unknown) => (error instanceof Error ? error.message : 'That didn’t work. Try again.');
