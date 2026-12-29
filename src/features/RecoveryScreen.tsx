import { useState } from 'react';
import type { Portfolio } from '../domain';
import { Actions, Button, Message, ScreenHeader, SectionTitle, Stack } from '../ui';
import { RestoreSteps } from './backups/RestoreScreen';
import { DriveSteps } from './drive/DriveScreen';
import { useApp, usePortfolio, useWorkspace } from './hooks';

/** Shown instead of the app when the saved data is damaged. The damaged copy stays as it is until a good one has been saved. */
export function RecoveryScreen({ problem }: { problem: string }) {
  const { drive, endRecovery } = useApp();
  const isBack = hasData(usePortfolio());
  const { portfolio } = useWorkspace();
  const [isDriveEmpty, setIsDriveEmpty] = useState(false);

  return (
    <>
      <ScreenHeader title="Get your data back" />
      <Stack>
        <Message tone="problem">{problem}</Message>
        <p>Nothing has been deleted. Bring back a good copy below, and the app keeps the damaged one on this device too. Please don’t clear your browser data.</p>
      </Stack>
      {/* A copy can arrive even when connecting didn't finish. */}
      {isBack && <Stack><Message tone="good">Your data is back on this device.</Message><Button onClick={endRecovery}>Open the app</Button></Stack>}
      {!isBack && isDriveEmpty && <Stack><Message tone="warning">There was no copy of your data to take from Google Drive. Try a backup below.</Message></Stack>}
      {drive.isOffered && (
        <>
          <SectionTitle title="From Google Drive" note="The newest copy" />
          <DriveSteps isInGuide whenOn={<Stack><Message tone="good">Connected to Google Drive.</Message></Stack>} onJoined={() => (hasData(portfolio.get().portfolio) ? endRecovery() : setIsDriveEmpty(true))} />
        </>
      )}
      <SectionTitle title="From a backup" />
      <RestoreSteps onRestored={endRecovery} />
      <Actions><Button look="link" onClick={() => location.reload()}>Try opening it again</Button></Actions>
    </>
  );
}

const hasData = ({ trades, cashEntries, movements, watchlist }: Portfolio) => trades.length + cashEntries.length + movements.length + watchlist.length > 0;
