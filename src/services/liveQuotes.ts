import { applySnapshot, applyTrade, type Instrument, type InstrumentKind, type Quote } from '../domain';
import type { ConnectionStatus, ProviderSet, QuoteEvents, QuoteProvider, QuoteProviderFactory } from '../providers';
import { createStore, type KeyedStore, type Store } from './store';

/** How long a provider may be down before a spare takes over. Hides brief drops. */
const GRACE = 10_000;

export type Connection = 'connecting' | 'live' | 'down';

export interface LiveQuotes {
  setInstruments(instruments: readonly Instrument[]): void;
  start(): void;
  /** Stops all price traffic, for when the app is hidden. */
  stop(): void;
  connection: Store<Connection>;
  isKeyRefused: Store<boolean>;
}

interface Slot {
  factory: QuoteProviderFactory;
  provider: QuoteProvider | null;
  status: ConnectionStatus;
  /** Down for longer than the grace period. */
  isOut: boolean;
  timer: ReturnType<typeof setTimeout> | undefined;
  notCovered: Set<string>;
}

/** Puts live prices into the quote store, choosing a provider for each instrument. */
export function createLiveQuotes(
  providers: Pick<ProviderSet, 'cryptoQuotes' | 'stockQuotes'>,
  quotes: KeyedStore<Quote>,
): LiveQuotes {
  const connection = createStore<Connection>('connecting');
  const isKeyRefused = createStore(false);
  const chains: { kind: InstrumentKind; slots: Slot[] }[] = [
    { kind: 'crypto', slots: providers.cryptoQuotes.map(emptySlot) },
    { kind: 'stock', slots: providers.stockQuotes.map(emptySlot) },
  ];
  let wanted: readonly Instrument[] = [];
  let isRunning = false;

  function assign(): void {
    if (!isRunning) return;
    for (const { kind, slots } of chains) {
      let waiting = wanted.filter((instrument) => instrument.kind === kind && instrument.priceSource === 'feed');
      for (const slot of slots) {
        const covered = waiting.filter((instrument) => !slot.notCovered.has(instrument.id));
        if (covered.length > 0) slot.provider ??= slot.factory(eventsFor(slot));
        slot.provider?.setInstruments(covered);
        // A provider that is out keeps trying, while the next one in line covers for it.
        if (!slot.isOut) waiting = waiting.filter((instrument) => slot.notCovered.has(instrument.id));
      }
    }
  }

  function eventsFor(slot: Slot): QuoteEvents {
    return {
      onTrade: (id, trade) => quotes.set(id, applyTrade(quotes.get(id), trade)),
      onSnapshot(id, snapshot) {
        const known = quotes.get(id);
        const previousClose = snapshot.previousClose ?? known?.previousClose ?? null;
        quotes.set(id, applySnapshot(known, { ...snapshot, previousClose }));
      },
      onStatus(status) {
        slot.status = status;
        if (status === 'live') {
          clearTimeout(slot.timer);
          slot.timer = undefined;
          const wasOut = slot.isOut;
          slot.isOut = false;
          if (wasOut) assign();
        } else if (status === 'down') {
          slot.timer ??= setTimeout(() => {
            slot.isOut = true;
            assign();
            updateConnection();
          }, GRACE);
        }
        updateConnection();
      },
      onNotCovered(id) {
        if (slot.notCovered.has(id)) return;
        slot.notCovered.add(id);
        assign();
      },
      onKeyRefused: () => isKeyRefused.set(true),
    };
  }

  function updateConnection(): void {
    const active = chains.flatMap((chain) => chain.slots).filter((slot) => slot.provider);
    if (active.some((slot) => slot.status === 'live')) connection.set('live');
    else if (active.length > 0 && active.every((slot) => slot.isOut)) connection.set('down');
  }

  return {
    connection,
    isKeyRefused,
    setInstruments(instruments) {
      wanted = instruments;
      assign();
    },
    start() {
      if (isRunning) return;
      isRunning = true;
      connection.set('connecting');
      assign();
    },
    stop() {
      isRunning = false;
      for (const slot of chains.flatMap((chain) => chain.slots)) {
        clearTimeout(slot.timer);
        slot.provider?.stop();
        Object.assign(slot, { provider: null, status: 'connecting', isOut: false, timer: undefined });
      }
    },
  };
}

function emptySlot(factory: QuoteProviderFactory): Slot {
  return { factory, provider: null, status: 'connecting', isOut: false, timer: undefined, notCovered: new Set() };
}
