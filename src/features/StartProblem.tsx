import { UnreadableDataError } from '../services';
import { Message, ScreenHeader } from '../ui';

/** Shown instead of the app when saved data can't be opened. The data is left exactly as it is. */
export function StartProblem({ error }: { error: unknown }) {
  return (
    <>
      <ScreenHeader title="Your data couldn’t be opened" />
      <div style={{ padding: '0 16px', display: 'grid', gap: 14, lineHeight: 1.45 }}>
        <Message tone="problem">{error instanceof UnreadableDataError ? error.message : 'The browser would not open this app’s storage.'}</Message>
        <p>Nothing has been changed or deleted. Please don’t clear your browser data.</p>
        <p>Close the app fully and open it again. If you see this again, keep it as it is until the cause is found.</p>
      </div>
    </>
  );
}
