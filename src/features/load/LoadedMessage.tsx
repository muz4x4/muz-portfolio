import { Actions, Button, Message, Note, Stack } from '../../ui';

export interface Loaded {
  trades: number;
  movements: number;
  replaced: number;
}

export function LoadedMessage({ loaded, onDone }: { loaded: Loaded; onDone(): void }) {
  const { trades, movements, replaced } = loaded;
  return (
    <>
      <Stack>
        <Message tone="good">
          <strong>Loaded and saved.</strong> {trades} new {trades === 1 ? 'trade' : 'trades'} and {movements} new cash {movements === 1 ? 'entry' : 'entries'}
          {replaced > 0 && `, and ${replaced} corrected`}.
        </Message>
      </Stack>
      <Actions><Button onClick={onDone}>Done</Button></Actions>
      <Note>If something looks wrong, you can go back to before it in Settings, Changes, until you close the app. Once you’re happy, make a backup.</Note>
    </>
  );
}
