import { NOTHING_PLANNED, readSliderChoice, type SliderChoice } from '../domain';
import type { SettingsStore } from '../storage';
import { createStore, type Store } from './store';

/** The amount last chosen on Cash and shares, kept for next time. On this device only: never in a backup, and never synced. */
export interface PlannedAmount extends Store<SliderChoice> {
  change(choice: SliderChoice): void;
}

/** `onUnsaved` is told when it couldn't be saved. It still works until the app closes. */
export async function openPlannedAmount(settings: SettingsStore, onUnsaved: () => void = () => undefined): Promise<PlannedAmount> {
  const store = createStore(readSliderChoice(await settings.get('plannedAmount')) ?? NOTHING_PLANNED);
  let isSaving = false;

  // A drag changes it many times a second, so while one is being saved the rest are skipped, except the last.
  async function save(): Promise<void> {
    if (isSaving) return;
    isSaving = true;
    try {
      let saved: SliderChoice | null = null;
      while (saved !== store.get()) {
        saved = store.get();
        await settings.set('plannedAmount', saved);
      }
    } catch {
      onUnsaved();
    } finally {
      isSaving = false;
    }
  }

  return {
    get: store.get,
    subscribe: store.subscribe,
    change(choice) {
      store.set(choice);
      void save();
    },
  };
}
