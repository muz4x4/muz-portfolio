/** Outside this app's own folder, so a Home Screen shows it with a way back. */
export function TermsLink({ children }: { children: string }) {
  return <a href="https://muz4x4.github.io/muz-apps/terms.html" target="_blank" rel="noopener noreferrer">{children}</a>;
}
