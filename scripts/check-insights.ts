/**
 * Checks a market summary that an assistant wrote, with the app's own code, and prints it as a row for the
 * Insights sheet, as JSON. Nothing is saved or sent, and nothing has to be installed first. What it prints
 * is personal data, so never keep it in this repo.
 *
 *   node scripts/check-insights.ts <file.json>
 */
import { readFile } from 'node:fs/promises';
import { toInsightsRow } from '../src/domain/insights.ts';

const [path] = process.argv.slice(2);
if (!path) {
  console.error('Give the path of one JSON file.');
  process.exit(2);
}
try {
  console.log(JSON.stringify(toInsightsRow(JSON.parse(await readFile(path, 'utf8')))));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
