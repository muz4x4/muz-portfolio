import { expect, it } from 'vitest';
import { needsFullTests } from './pickTests.ts';

const VERSION = ['--- a/package.json', '+++ b/package.json', '@@ -3 +3 @@', '-  "version": "0.1.0",', '+  "version": "0.1.1",'].join('\n');

it('keeps looks, wording and a new version number to the fast tests', () => {
  expect(needsFullTests(['src/features/home/HomeScreen.tsx', 'src/ui/theme.css', 'CLAUDE.md', 'package.json', 'src/domain/merge.test.ts'], VERSION)).toBe(false);
});

it.each([
  'src/domain/position.ts', 'src/storage/database.ts', 'src/services/updates.ts', 'src/backup/envelope.ts', 'src/imports/csv.ts', 'src/providers/allowedHosts.ts',
  'src/features/backups/RestoreScreen.tsx', 'src/features/drive/DriveScreen.tsx', 'src/features/RecoveryScreen.tsx', 'public/worker-fetch.js', 'vite.config.ts', '.github/workflows/checks.yml', 'something/new.ts',
])('gives %s the full tests', (file) => {
  expect(needsFullTests(['CLAUDE.md', file], '')).toBe(true);
});

it('gives a changed library the full tests', () => {
  expect(needsFullTests(['package.json'], `${VERSION}\n-    "idb": "^8.0.4",\n+    "idb": "^9.0.0",`)).toBe(true);
});
