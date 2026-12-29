import { Note, ScreenHeader } from '../../ui';
import { useWorkspace } from '../hooks';
import { goBack, goInstead } from '../router';
import { LoadFilesSteps } from './LoadFilesSteps';

/** Brings in a broker's history. The setup guide uses the same steps. */
export function LoadFilesScreen() {
  const { mode } = useWorkspace();
  return (
    <>
      <ScreenHeader title="Load files" subtitle="IG or Yahoo files, statements, screenshots" onBack={goBack} />
      {mode === 'demo'
        ? <Note>Leave the demo before you load files, so they go into your own data.</Note>
        : <LoadFilesSteps onLoaded={() => goInstead({ screen: 'money' })} />}
    </>
  );
}
