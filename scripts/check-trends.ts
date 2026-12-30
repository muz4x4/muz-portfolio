/**
 * Checks the trends an assistant wrote, with the app's own code, and prints them as a row for the Insights
 * sheet, as JSON. Nothing is saved or sent. What it prints is personal data, so never keep it in this repo.
 *
 *   node scripts/check-trends.ts <words.json> <figures.json>
 */
import { readFile } from 'node:fs/promises';
import { toTrendsRow } from '../src/domain/trends.ts';
import { joinTrends, type TrendFigures } from './trendFigures.ts';

const [words, figures] = process.argv.slice(2);
if (!words || !figures) {
  console.error('Give the path of the words, and of the figures.');
  process.exit(2);
}
try {
  const read = async (file: string): Promise<unknown> => JSON.parse(await readFile(file, 'utf8'));
  console.log(JSON.stringify(toTrendsRow(joinTrends(await read(words), await read(figures) as TrendFigures, new Date()))));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
