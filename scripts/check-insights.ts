/**
 * Checks a market summary that an assistant wrote, with the app's own code, and prints it as a row for the
 * Insights sheet, as JSON. Nothing is saved or sent, and nothing has to be installed first. What it prints
 * is personal data, so never keep it in this repo.
 *
 *   node scripts/check-insights.ts <file.json> [figures.json]
 *
 * With the figures from `get-insights-figures.ts`, the first file needs only the words.
 */
import { readFile } from 'node:fs/promises';
import { toInsightsRow } from '../src/domain/insights.ts';
import { joinWords, type Figures } from './insightsFigures.ts';

const [path, figuresPath] = process.argv.slice(2);
if (!path) {
  console.error('Give the path of a JSON file, and of the figures if they are in their own.');
  process.exit(2);
}
try {
  const read = async (file: string): Promise<unknown> => JSON.parse(await readFile(file, 'utf8'));
  const written = await read(path);
  console.log(JSON.stringify(toInsightsRow(figuresPath ? joinWords(written, await read(figuresPath) as Figures, new Date()) : written)));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
