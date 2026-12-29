/**
 * Splits a price into the part that is as it was and the part from the first new digit on.
 * A price that grows or shrinks by a digit has all its digits changed, because none keeps its place.
 */
export function changedDigits(before: string, after: string): [same: string, changed: string] {
  if (before === after) return [after, ''];
  let start = after.search(/\d/);
  if (before.length === after.length) while (before[start] === after[start]) start += 1;
  return [after.slice(0, start), after.slice(start)];
}
