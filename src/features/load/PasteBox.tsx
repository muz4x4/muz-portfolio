import { useEffect, useEffectEvent, useState } from 'react';
import { Button, Message } from '../../ui';
import styles from './load.module.css';

const SAVE_INSTEAD = 'save the file first: in Mail, press and hold it, tap Share or Save to Files, then tap Choose files here.';
const NOT_A_FILE = `That was text, not a file. Copy the attachment itself, not the words in the email. If that isn’t offered, ${SAVE_INSTEAD}`;
const NOTHING_CAME = `No file came through. Press and hold in the box and choose Paste, or press Ctrl+V or ⌘V. Some phones and tablets never pass a pasted file to a web app. If yours doesn’t, ${SAVE_INSTEAD}`;

/** Takes copied or dragged files, as often as the user likes. */
export function PasteBox({ isDisabled, onFiles }: { isDisabled: boolean; onFiles(files: File[]): void }) {
  const [problem, setProblem] = useState<string | null>(null);

  const receive = useEffectEvent((data: DataTransfer | null) => {
    if (isDisabled) return;
    const files = [...(data?.files ?? [])];
    setProblem(files.length > 0 ? null : data?.getData('text/plain') ? NOT_A_FILE : NOTHING_CAME);
    if (files.length > 0) onFiles(files);
  });

  // Heard anywhere on the screen, because on a computer nobody clicks the box first.
  useEffect(() => {
    const paste = (event: ClipboardEvent) => {
      event.preventDefault();
      receive(event.clipboardData);
    };
    const allowDrop = (event: DragEvent) => event.preventDefault();
    const drop = (event: DragEvent) => {
      event.preventDefault();
      receive(event.dataTransfer);
    };
    window.addEventListener('paste', paste);
    window.addEventListener('dragover', allowDrop);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('paste', paste);
      window.removeEventListener('dragover', allowDrop);
      window.removeEventListener('drop', drop);
    };
  }, []);

  /** Most browsers give a button only text and pictures, never other files, so this often ends in advice. */
  async function readClipboard(): Promise<void> {
    setProblem(null);
    try {
      const items = await navigator.clipboard.read();
      const files: File[] = [];
      for (const item of items) {
        const type = item.types.find((name) => name === 'application/pdf' || name === 'text/csv' || name.startsWith('image/'));
        if (type) files.push(new File([await item.getType(type)], type === 'text/csv' ? 'Pasted file.csv' : type === 'application/pdf' ? 'Pasted statement.pdf' : 'Pasted screenshot', { type }));
      }
      if (files.length > 0) onFiles(files);
      else setProblem(items.some((item) => item.types.includes('text/plain')) ? NOT_A_FILE : NOTHING_CAME);
    } catch {
      setProblem(NOTHING_CAME);
    }
  }

  return (
    <div className={styles.paste}>
      {/* Editable, because a phone offers Paste only where something could be typed. It never keeps what is typed. */}
      <div
        className={styles.pasteArea} contentEditable={!isDisabled} suppressContentEditableWarning role="textbox" aria-label="Paste files here" inputMode="none"
        data-hint="Or paste copied files here" onInput={(event) => { event.currentTarget.textContent = ''; }}
      />
      <Button look="raised" disabled={isDisabled} style={{ width: 'auto' }} onClick={() => void readClipboard()}>Paste</Button>
      {problem && <div className={styles.pasteProblem}><Message tone="warning">{problem}</Message></div>}
    </div>
  );
}
