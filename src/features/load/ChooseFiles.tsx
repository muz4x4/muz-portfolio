import { useState, type ChangeEvent } from 'react';
import { ImportError, openFiles, type OpenedFiles } from '../../services';
import { Actions, Button, IconButton, Message, Note, Row, SectionTitle, Stack } from '../../ui';
import { DataGuides, UpdateFromIg } from '../guides';
import { usePortfolio, useWorkspace } from '../hooks';
import styles from './load.module.css';

export function ChooseFiles({ onOpened }: { onOpened(opened: OpenedFiles): void }) {
  const { market } = useWorkspace();
  const portfolio = usePortfolio();
  const [files, setFiles] = useState<File[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [isReading, setIsReading] = useState(false);

  /** Adds to the list, because some phones let only one file be picked at a time. */
  function add(event: ChangeEvent<HTMLInputElement>): void {
    const chosen = [...(event.target.files ?? [])];
    // Lets the same file be picked again after it is removed.
    event.target.value = '';
    setProblem(null);
    setFiles((before) => [...before.filter((file) => !chosen.some(({ name }) => name === file.name)), ...chosen]);
  }

  async function process(): Promise<void> {
    setIsReading(true);
    setProblem(null);
    try {
      onOpened(await openFiles(files, portfolio, market.rates));
    } catch (error) {
      setProblem(error instanceof ImportError ? error.message : 'Those files couldn’t be opened. Choose them again.');
      setIsReading(false);
    }
  }

  return (
    <>
      <Stack>
        <UpdateFromIg look="plain" isOnLoadFiles />
        <label className={styles.picker} data-look={files.length > 0 ? 'again' : 'first'}>
          {/* No file types are listed, because an iPhone could then grey out files it should allow. */}
          <input type="file" multiple disabled={isReading} onChange={add} />
          {files.length > 0 ? 'Add more files' : 'Choose files'}
        </label>
      </Stack>
      {files.map((file) => (
        <Row
          key={file.name} icon="file" title={<span className={styles.fileName}>{file.name}</span>}
          end={<IconButton icon="close" label={`Remove ${file.name}`} disabled={isReading} onClick={() => setFiles(files.filter((other) => other !== file))} />}
        />
      ))}
      {problem && <div className={styles.message}><Message tone="problem">{problem}</Message></div>}
      {files.length > 0 && <Actions><Button disabled={isReading} onClick={() => void process()}>{isReading ? 'Processing…' : 'Process'}</Button></Actions>}
      <Note>Choose them all at once. Nothing is saved until you’ve checked it, and the files never leave this device. If it doesn’t know a company’s ticker, it looks up the company’s name with Finnhub. Loading a newer download later adds only what’s new.</Note>
      <SectionTitle title="How to get your files" />
      <div style={{ padding: '0 12px 16px' }}><DataGuides /></div>
    </>
  );
}
