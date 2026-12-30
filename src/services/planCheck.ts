import { OTHER_INDICATORS } from '../domain';
import { ProviderError, type IndicatorCheck } from '../providers';
import { createStore, type Store } from './store';

export interface PlanCheckState {
  stage: 'resting' | 'checking' | 'finished' | 'failed';
  /** Ids of the indicators found, and of those the plan lacks, since the app opened. */
  found: readonly string[];
  lacking: readonly string[];
}

export interface PlanCheck {
  state: Store<PlanCheckState>;
  /** How many requests a whole check uses from the plan's daily allowance. */
  size: number;
  /** Safe to call again. It goes on from where a failed check stopped. */
  start(): Promise<void>;
}

/** Asks which of the indicators the app knows are in the user's plan, one at a time and only when the user wants it. */
export function createPlanCheck(isInPlan: IndicatorCheck, gap = 1_000): PlanCheck {
  const state = createStore<PlanCheckState>({ stage: 'resting', found: [], lacking: [] });
  const isAnswered = (id: string) => state.get().found.includes(id) || state.get().lacking.includes(id);
  return {
    state,
    size: OTHER_INDICATORS.length,
    async start() {
      if (state.get().stage === 'checking') return;
      state.set({ ...state.get(), stage: 'checking' });
      try {
        for (const { instrument } of OTHER_INDICATORS) {
          if (isAnswered(instrument.id)) continue;
          const list = (await isInPlan(instrument)) ? 'found' : 'lacking';
          state.set({ ...state.get(), [list]: [...state.get()[list], instrument.id] });
          await new Promise((resolve) => setTimeout(resolve, gap));
        }
        state.set({ ...state.get(), stage: 'finished' });
      } catch (error) {
        state.set({ ...state.get(), stage: 'failed' });
        if (!(error instanceof ProviderError)) throw error;
      }
    },
  };
}
