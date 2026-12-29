import { dropOverride, isCashWorkedOut, setCash } from '../../domain';
import { useWorkspace } from '../hooks';

/** Sets cash to what the records say, as one step that Undo takes back. */
export function useWorkedOutCash(): (balance: number) => Promise<string | null> {
  const { portfolio: store } = useWorkspace();
  return (balance) => store.edit((data) => (isCashWorkedOut(data)
    ? dropOverride(data)
    : setCash(data, { id: crypto.randomUUID(), balance, enteredAt: Date.now(), note: 'Worked out from your records' })));
}
