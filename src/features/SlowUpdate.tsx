import { Button, Message } from '../ui';
import { useApp } from './hooks';

/** What to do about a new version that is taking too long to download. */
export function SlowUpdate({ hasReopened }: { hasReopened: boolean }) {
  const { updates } = useApp();
  return (
    <>
      <div role="status">
        <Message tone={hasReopened ? 'warning' : 'plain'}>
          {hasReopened
            ? 'The new version still hasn’t arrived. If this is here in a minute, close the app fully, by swiping it away in the app switcher, then open it again. Your data stays.'
            : 'The new version is taking longer than usual. The app will open itself again once you stop touching the screen and nothing is half done.'}
        </Message>
      </div>
      {/* Opening it again has been tried by then. */}
      {!hasReopened && <Button look="link" onClick={updates.reopen}>Open the app again now</Button>}
    </>
  );
}
