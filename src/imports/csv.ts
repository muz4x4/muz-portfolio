/** Reads a CSV file into rows, each keyed by the column names in the first line. */
export function readCsv(text: string): { columns: string[]; rows: Record<string, string>[] } {
  const [head = [], ...lines] = splitCsv(text.replace(/^\uFEFF/, ''));
  const columns = head.map((name) => name.trim());
  const rows = lines
    .filter((cells) => cells.some((cell) => cell.trim() !== ''))
    .map((cells) => Object.fromEntries(columns.map((name, index) => [name, (cells[index] ?? '').trim()])));
  return { columns, rows };
}

/** A quoted cell may hold commas, line breaks and doubled quotes. */
function splitCsv(text: string): string[][] {
  const lines: string[][] = [];
  let cells: string[] = [];
  const pattern = /(?:"((?:[^"]|"")*)"|([^,\r\n]*))(,|\r?\n|\r|$)/g;
  for (const [whole, quoted, plain = '', end] of text.matchAll(pattern)) {
    if (whole === '' && cells.length === 0) break;
    cells.push(quoted === undefined ? plain : quoted.replaceAll('""', '"'));
    if (end === ',') continue;
    lines.push(cells);
    cells = [];
  }
  return lines;
}

/** A plain number that may have a sign, commas or a currency symbol. Null for blanks and dashes. */
export function readNumber(text: string | undefined): number | null {
  const tidy = (text ?? '').replace(/A?\$|[,\s]/g, '');
  return /^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(tidy) ? Number(tidy) : null;
}
