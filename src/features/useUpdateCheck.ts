import { useState } from 'react';
import type { CheckResult } from '../services';
import { useApp } from './hooks';

/** An answer can come at once. Held this long, "Checking…" is seen, so a second tap doesn't look ignored. */
const SHOW_FOR = 800;

/** Looks for a new version when the user asks, and says how it is going: `no` until then, and `yes` while it looks. */
export function useUpdateCheck() {
  const { updates } = useApp();
  const [looking, setLooking] = useState<'no' | 'yes' | CheckResult>('no');

  async function look(): Promise<void> {
    setLooking('yes');
    const [result] = await Promise.all([updates.check(), new Promise((resolve) => setTimeout(resolve, SHOW_FOR))]);
    setLooking(result);
  }
  return { looking, look };
}
