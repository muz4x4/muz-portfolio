import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { isSamePassphrase, passphraseProblem } from '../../services';
import { Actions, Button, Card, Field, Message, Stack, TickBox } from '../../ui';
import { CopyButton } from '../CopyButton';
import { useApp } from '../hooks';
import { PassphraseField } from './PassphraseField';

/**
 * Chooses the words that lock every backup made on this device: four suggested ones, or the user's own.
 * They are always in plain view, so they can be checked and saved. Typing them once more proves the user's own
 * copy is right, and gives the device a password box to save them from. Some ignore a box that only the page filled in.
 */
export function PassphraseForm({ onDone }: { onDone?: () => void }) {
  const { backups } = useApp();
  const [suggested, setSuggested] = useState('');
  const [typed, setTyped] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [repeated, setRepeated] = useState('');
  const [isKept, setIsKept] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [isSaving, setIsSaving] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const tickBox = useRef<HTMLInputElement>(null);
  /** The same as `isTyping`, for words that arrive after the user has switched. */
  const isOwn = useRef(false);

  const chosen = isTyping ? typed : suggested;
  const tooShort = passphraseProblem(chosen);
  const isRepeated = isSamePassphrase(chosen, repeated);
  const missing = tooShort ?? (!isRepeated ? 'Type or paste it in the box above' : isKept ? null : 'Tick the box above to go on');

  const suggest = useCallback(() => {
    const show = (words: string) => {
      setSuggested(words);
      // Loading the word list can take a while, and what is typed below may now be about the user's own.
      if (isOwn.current) return;
      // These were about the words before.
      setRepeated('');
      setIsKept(false);
    };
    // Typing their own still works if the word list can't be loaded.
    backups.suggestPassphrase().then(show, () => {
      isOwn.current = true;
      setIsTyping(true);
    });
  }, [backups]);
  useEffect(suggest, [suggest]);

  function switchWay(): void {
    isOwn.current = !isTyping;
    setIsTyping(!isTyping);
    setRepeated('');
    setIsKept(false);
  }

  async function save(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (tooShort) return;
    if (!isRepeated) return form.current?.querySelector<HTMLInputElement>('[name="password"]')?.focus();
    if (!isKept) return tickBox.current?.focus();
    setIsSaving(true);
    try {
      await backups.setPassphrase(chosen);
      onDone?.();
    } catch {
      setProblem('It could not be saved. Close and reopen the app, then try again.');
      setIsSaving(false);
    }
  }

  return (
    <form ref={form} onSubmit={(event) => void save(event)}>
      {isTyping ? (
        <Stack>
          <Field
            label="Your own passphrase" autoCapitalize="none" value={typed} hint="At least 12 letters. Four or more random words work well."
            onChange={(event) => { setTyped(event.target.value); setIsKept(false); }}
          />
        </Stack>
      ) : (
        <Card>
          <div style={{ color: 'var(--muted)' }}>Four random words, made on this device</div>
          <p aria-live="polite" style={{ font: '700 32px/1.25 var(--heading)', margin: '6px 0 14px', minHeight: 80, userSelect: 'text', WebkitUserSelect: 'text' }}>{suggested}</p>
          <div style={{ display: 'flex', gap: 8 }}>
            <div style={{ flex: 1 }}><Button look="raised" onClick={suggest}>Different words</Button></div>
            <CopyButton text={suggested} label="Copy" fallback="Copying was refused. Press and hold the words to select them." />
          </div>
        </Card>
      )}
      <Actions><Button look="link" onClick={switchWay}>{isTyping ? 'Suggest four words instead' : 'Type my own instead'}</Button></Actions>
      <Stack>
        <PassphraseField
          label={isTyping ? 'Type it again' : 'Now type or paste the four words here'} value={repeated}
          problem={repeated !== '' && !isRepeated && repeated.length >= chosen.length ? 'That doesn’t match. Check it against the words above.' : undefined}
          hint="Your device may then offer to save it as “Muz Portfolio”. Say yes, and Face ID can fill it in next time."
          onChange={(event) => setRepeated(event.target.value)}
        />
        <Message tone="warning"><strong>Nobody can recover it.</strong> Without it, your backups can’t be opened. Save it in a password manager, or write it down.</Message>
        <TickBox ref={tickBox} isTicked={isKept} onChange={setIsKept}>I’ve saved this passphrase in my password manager, or written it down</TickBox>
        {problem && <Message tone="problem">{problem}</Message>}
      </Stack>
      <Actions>
        {/* Not switched off while something is missing, so its words stay easy to read. */}
        <Button type="submit" look={missing ? 'raised' : 'primary'} disabled={isSaving}>
          {isSaving ? 'Setting it…' : (missing ?? 'Use this passphrase')}
        </Button>
      </Actions>
    </form>
  );
}
