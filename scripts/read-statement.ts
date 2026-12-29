/**
 * Reads one broker statement with the app's own reader and prints it as a row for the statement
 * inbox, as JSON. Nothing is saved or sent. What it prints is personal data, so never keep it in this repo.
 *
 *   node scripts/read-statement.ts <file.pdf>
 */
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { createServer } from 'vite';

const [path] = process.argv.slice(2);
if (!path) {
  console.error('Give the path of one PDF statement.');
  process.exit(2);
}

// Vite loads the app's source just as the build does, so there is only one reader to keep right.
const vite = await createServer({ server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
try {
  const { openImportFile, toInboxRow } = (await vite.ssrLoadModule('/src/imports/index.ts')) as typeof import('../src/imports/index.ts');
  const file = new File([await readFile(path)], basename(path));
  const statement = await openImportFile(file, new Date().toISOString().slice(0, 10));
  if (statement.kind !== 'broker-statement') throw new Error('That isn’t a broker statement.');
  console.log(JSON.stringify(await toInboxRow(statement)));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  await vite.close();
}
