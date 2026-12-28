import { useState, type ReactNode } from 'react';
import { Button } from '../ui';

/** Copies text and says so. If the device refuses, `fallback` says how to copy it by hand. */
export function CopyButton({ text, label, fallback }: { text: string; label: string; fallback: ReactNode }) {
  const [outcome, setOutcome] = useState<{ text: string; isCopied: boolean } | null>(null);
  // An answer about earlier text says nothing about this one.
  const current = outcome?.text === text ? outcome : null;

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      setOutcome({ text, isCopied: true });
    } catch {
      setOutcome({ text, isCopied: false });
    }
  }

  return (
    <div style={{ flex: 1 }}>
      <Button look="raised" onClick={() => void copy()}><span aria-live="polite">{current?.isCopied ? 'Copied ✓' : label}</span></Button>
      {current?.isCopied === false && <p role="alert" style={{ marginTop: 8, overflowWrap: 'anywhere' }}>{fallback}</p>}
    </div>
  );
}
