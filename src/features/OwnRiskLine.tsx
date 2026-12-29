import { useState } from 'react';
import { Button, Dialog } from '../ui';

/** The words of https://muz4x4.github.io/muz-apps/terms.html, kept here so they open offline. Change both together. */
const TERMS: [title: string, text: string][] = [
  ['Free to use.', 'You can use the apps at no cost.'],
  ['As is, with no support.', 'An app may have faults, change or stop working at any time. Apps marked Beta are still being tested.'],
  ['At your own risk.', 'As far as the law allows, no responsibility is taken for any loss, damage or mistake. The money apps are not financial advice, and the driving game can’t tell you whether a real track is safe.'],
  ['Your data.', 'What you enter is kept on your own device, unless you choose to send it elsewhere, such as to your Google Drive or to friends in a race. Some apps also get prices or videos from other companies, whose own terms apply.'],
  ['Your backups.', 'Backing up is up to you. Clearing your browser’s data, or losing your device or passphrase, can delete everything for good.'],
  ['Copyright.', '© 2026 Muz. All rights reserved. You may use the apps, but don’t copy, change or sell an app, its pictures or its code unless a licence that came with it allows that. You may copy the 4x4 game’s race server to run your own races. Parts made by others keep their own licences.'],
  ['Your rights.', 'Nothing here removes rights that the law gives you, including under Australian consumer law.'],
];

/** The terms open over the screen, because on a Home Screen a separate page has no way back. */
export function OwnRiskLine() {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      © 2026 Muz. Free to use at your own risk.{' '}
      <button type="button" onClick={() => setIsOpen(true)} style={{ minHeight: 44, padding: '0 8px', color: 'var(--accent)', textDecoration: 'underline' }}>Terms</button>
      {isOpen && (
        <Dialog label="Terms of use">
          <h2 style={{ fontSize: 22, padding: 0, color: 'var(--ink)' }}>Terms of use</h2>
          <p style={{ margin: '8px 0' }}>These terms cover every app on Muz Apps. By using an app, you agree to them.</p>
          <ol style={{ color: 'var(--ink)', margin: '0 0 14px', paddingLeft: 22, display: 'grid', gap: 8, lineHeight: 1.4 }}>
            {TERMS.map(([title, text]) => <li key={title}><strong>{title}</strong> {text}</li>)}
          </ol>
          <p style={{ marginBottom: 14, color: 'var(--muted)' }}>Last changed 28 December 2026.</p>
          <div style={{ position: 'sticky', bottom: 0 }}><Button look="light" onClick={() => setIsOpen(false)}>Close</Button></div>
        </Dialog>
      )}
    </>
  );
}
