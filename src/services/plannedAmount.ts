import { NOTHING_PLANNED, type SliderChoice } from '../domain';
import type { ChoiceStore } from './choices';
import { createStore, type Store } from './store';

/** A drag changes it many times a second, and each save is of every choice, so it waits for the finger to rest. */
const SAVE_AFTER = 400;

/** The amount last chosen on Cash and shares. It is one of the user's choices, so it is in backups and on their other devices. */
export interface PlannedAmount extends Store<SliderChoice> {
  /** Saved at once, because the app may be closed straight after. */
  change(choice: SliderChoice): void;
  /** One of many on the way, so it is saved once the finger rests. */
  drag(choice: SliderChoice): void;
  /** Saves it now if it is still waiting to be. */
  flush(): void;
}

export function createPlannedAmount(choices: ChoiceStore): PlannedAmount {
  const saved = () => choices.get().plannedAmount ?? NOTHING_PLANNED;
  const store = createStore(saved());
  let timer: ReturnType<typeof setTimeout> | undefined;

  function flush(): void {
    if (timer === undefined) return;
    clearTimeout(timer);
    timer = undefined;
    choices.change({ plannedAmount: store.get() });
  }

  // Another device's choice, or a backup's, shows at once, but never over one being made here, which is later.
  choices.subscribe(() => { if (timer === undefined) store.set(saved()); });

  return {
    get: store.get,
    subscribe: store.subscribe,
    change(choice) {
      clearTimeout(timer);
      timer = undefined;
      store.set(choice);
      choices.change({ plannedAmount: choice });
    },
    drag(choice) {
      store.set(choice);
      clearTimeout(timer);
      timer = setTimeout(flush, SAVE_AFTER);
    },
    flush,
  };
}
