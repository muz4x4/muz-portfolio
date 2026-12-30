import { moveInWatchlist, nameOf, removeFromWatchlist, type Instrument } from '../../domain';
import { IconButton, ReorderableList, Row } from '../../ui';
import { useWorkspace } from '../hooks';
import { describeCoin, tickerLabel } from '../tickerLabel';

/** Things the user follows, to put in order or remove. */
export function WatchedList({ items }: { items: readonly Instrument[] }) {
  const { portfolio: store } = useWorkspace();
  return (
    <ReorderableList items={items} onMove={(id, steps) => store.edit((data) => moveInWatchlist(data, id, steps))}>
      {(id, handle) => {
        const instrument = items.find((item) => item.id === id);
        if (!instrument) return null;
        const { kind } = instrument;
        const name = nameOf(instrument);
        return (
          <Row
            title={name} detail={kind === 'crypto' ? describeCoin(instrument) : kind === 'currency' ? 'Exchange rate' : tickerLabel(instrument)}
            end={
              <span style={{ display: 'flex', alignItems: 'center', marginRight: -8 }}>
                <IconButton icon="close" label={`Remove ${name}`} onClick={() => void store.edit((data) => removeFromWatchlist(data, id))} />
                {handle}
              </span>
            }
          />
        );
      }}
    </ReorderableList>
  );
}
