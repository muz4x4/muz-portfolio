import { Component, type ReactNode } from 'react';
import { Button, Message, ScreenHeader } from '../ui';

/**
 * Shows a way out when a screen breaks, where React would otherwise leave the page blank.
 * Saved data is never touched here, so the worst that is lost is something half typed.
 */
export class CrashScreen extends Component<{ children: ReactNode }, { error: unknown }> {
  override state: { error: unknown } = { error: null };

  static getDerivedStateFromError(error: unknown) {
    // Anything can be thrown, even nothing.
    return { error: error ?? new Error('Unknown') };
  }

  private reopen(address: string): void {
    location.hash = address;
    location.reload();
  }

  override render() {
    const { error } = this.state;
    if (error === null) return this.props.children;
    return (
      <main>
        <ScreenHeader title="Something went wrong" />
        <div style={{ padding: '0 16px', display: 'grid', gap: 14, lineHeight: 1.45 }}>
          <Message tone="problem">This screen stopped working. Your saved data hasn’t been changed.</Message>
          <Button onClick={() => this.reopen(location.hash)}>Try again</Button>
          <Button look="plain" onClick={() => this.reopen('#/home')}>Go to Home</Button>
          <p>If it keeps happening, please don’t clear your browser data. Pass on these details:</p>
          <p style={{ color: 'var(--muted)', overflowWrap: 'anywhere' }}>Version {__APP_VERSION__}, {location.hash.split('/')[1] || 'home'}: {error instanceof Error ? error.message : String(error)}</p>
        </div>
      </main>
    );
  }
}
