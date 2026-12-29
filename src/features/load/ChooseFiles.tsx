import { useState, type ChangeEvent } from 'react';
import { ImportError, openFiles, type AccountQuestion, type FileQuestions, type OpenedFiles } from '../../services';
import { Actions, Button, IconButton, Message, Note, ProgressBar, Row, SectionTitle, Stack } from '../../ui';
import { DataGuides, KeepUpToDate, UpdateFromIg } from '../guides';
import { usePortfolio, useWorkspace } from '../hooks';
import { AccountQuestionCard } from './AccountQuestionCard';
import { CheckSlips } from './CheckSlips';
import styles from './load.module.css';
import { PasteBox } from './PasteBox';

/** Pasted files can share a name, so a name alone doesn't say which is which. */
const keyOf = ({ name, size, lastModified }: File) => `${name} ${size} ${lastModified}`;

export function ChooseFiles({ onOpened }: { onOpened(opened: OpenedFiles): void }) {
  const { market, choices } = useWorkspace();
  const portfolio = usePortfolio();
  const [files, setFiles] = useState<File[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [isReading, setIsReading] = useState(false);
  const [asking, setAsking] = useState<{ question: AccountQuestion; answer(isYes: boolean): void } | null>(null);
  const [slips, setSlips] = useState<{ pictures: Parameters<FileQuestions['checkSlips']>[0]; answer: Parameters<typeof CheckSlips>[0]['onDone'] } | null>(null);
  const [reading, setReading] = useState<{ picture: number; of: number } | null>(null);

  /** Adds to the list, because files can come one at a time and by both ways. */
  function add(chosen: File[]): void {
    setProblem(null);
    setFiles((before) => [...new Map([...before, ...chosen].map((file) => [keyOf(file), file])).values()]);
  }

  function choose(event: ChangeEvent<HTMLInputElement>): void {
    const chosen = [...(event.target.files ?? [])];
    // Lets the same file be picked again after it is removed.
    event.target.value = '';
    add(chosen);
  }

  /** The reading waits here until the user has answered. */
  const confirm: FileQuestions['confirm'] = async (question, fingerprint) => {
    const isYes = await new Promise<boolean>((answer) => setAsking({ question, answer }));
    setAsking(null);
    if (isYes) choices.change({ accounts: [...choices.get().accounts, fingerprint] });
    return isYes;
  };

  const checkSlips: FileQuestions['checkSlips'] = async (pictures) => {
    const trades = await new Promise<Awaited<ReturnType<FileQuestions['checkSlips']>>>((answer) => setSlips({ pictures, answer }));
    setSlips(null);
    return trades;
  };

  async function process(): Promise<void> {
    setIsReading(true);
    setProblem(null);
    try {
      const opened = await openFiles(files, portfolio, market.rates, { accepted: choices.get().accounts, confirm, checkSlips }, (picture, of) => setReading({ picture, of }));
      if (opened) onOpened(opened);
      else setIsReading(false);
    } catch (error) {
      setProblem(error instanceof ImportError ? error.message : 'Those files couldn’t be opened. Choose them again.');
      setIsReading(false);
    } finally {
      setReading(null);
    }
  }

  if (slips) return <CheckSlips pictures={slips.pictures} onDone={slips.answer} />;

  return (
    <>
      <Stack>
        <UpdateFromIg look="plain" isOnLoadFiles />
        <label className={styles.picker} data-look={files.length > 0 ? 'again' : 'first'}>
          {/* No file types are listed, because an iPhone could then grey out files it should allow. */}
          <input type="file" multiple disabled={isReading} onChange={choose} />
          {files.length > 0 ? 'Add more files' : 'Choose files'}
        </label>
        <PasteBox isDisabled={isReading} onFiles={add} />
      </Stack>
      {files.map((file) => (
        <Row
          key={keyOf(file)} icon="file" title={<span className={styles.fileName}>{file.name}</span>}
          end={<IconButton icon="close" label={`Remove ${file.name}`} disabled={isReading} onClick={() => setFiles(files.filter((other) => other !== file))} />}
        />
      ))}
      {problem && <div className={styles.message}><Message tone="problem">{problem}</Message></div>}
      {asking && <AccountQuestionCard question={asking.question} onAnswer={asking.answer} />}
      {reading && (
        <Stack>
          <div role="status">Reading screenshot {reading.picture} of {reading.of}…</div>
          <ProgressBar label="Reading your screenshots" fraction={reading.picture / (reading.of + 1)} />
        </Stack>
      )}
      {files.length > 0 && !asking && <Actions><Button disabled={isReading} onClick={() => void process()}>{isReading ? 'Processing…' : 'Process'}</Button></Actions>}
      <Note>Choose them all at once. Nothing is saved until you’ve checked it, and the files never leave this device. Screenshots are read here too, and only the details are kept. If the app doesn’t know a company’s ticker, it looks up the company’s name with Finnhub. Loading a newer download later adds only what’s new.</Note>
      <SectionTitle title="Keeping up to date" />
      <KeepUpToDate />
      <SectionTitle title="How to get your files" />
      <div style={{ padding: '0 12px 16px' }}><DataGuides /></div>
    </>
  );
}
