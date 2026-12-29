import { isStatementNumber, isStatementNumberOf, type Movement } from '../domain';
import { daysApart, NEAR_DAYS, SAME_DAY, type Ask, type Merged } from './importMatching';

export function mergeMovements(saved: readonly Movement[], incoming: readonly Movement[], ask: Ask): Merged<Movement> {
  const replacements = new Map<string, Movement>();
  const unmatched: Movement[] = [];
  const unchanged = new Set<string>();

  for (const movement of incoming) {
    const match = saved.find((other) => other.id === movement.id || (hasReference(other, movement) && other.amount === movement.amount));
    const isSame = match?.amount === movement.amount && match.date === movement.date;
    if (!match) unmatched.push(movement);
    // A changed kind or note is the user's own label, so it stays.
    else if (isStatementNumberOf(match.reference, movement.reference) && isSame) replacements.set(match.id, { ...match, reference: movement.reference });
    else if (isSame || isStatementNumberOf(movement.reference, match.reference)) unchanged.add(match.id);
    else if (ask({ id: `changed ${match.id}`, kind: 'changed-movement', saved: match, incoming: movement })) replacements.set(match.id, { ...movement, id: match.id });
    else unchanged.add(match.id);
  }

  // A statement's number that isn't the file's reference with a digit in front would add the same payment twice.
  const matched = new Set(saved.filter((other) => incoming.some((movement) => movement.id === other.id || hasReference(other, movement))));
  const settled = new Set<Movement>();
  for (const movement of unmatched) {
    const match = saved.find((other) => !matched.has(other) && other.reference !== null && movement.reference !== null && other.amount === movement.amount
      && (isStatementNumber(other.reference) !== isStatementNumber(movement.reference)) && daysApart(movement, other) <= SAME_DAY);
    if (!match) continue;
    matched.add(match);
    if (!ask({ id: `same ${match.id} ${movement.id}`, kind: 'same-movement', saved: match, incoming: movement })) continue;
    settled.add(movement);
    if (isStatementNumber(movement.reference)) unchanged.add(match.id);
    else replacements.set(match.id, { ...movement, id: match.id, kind: match.kind, note: match.note });
  }

  const taken = new Set<Movement>(settled);
  const settle = (movement: Movement, match: Movement) => {
    taken.add(match);
    replacements.set(movement.id, { ...match, id: movement.id, kind: movement.kind });
  };
  const loose = saved.filter((movement) => movement.reference === null);
  const nearby = (movement: Movement, days: number) => unmatched.find((other) => !taken.has(other) && other.amount === movement.amount && daysApart(movement, other) <= days);
  const unsure = loose.filter((movement) => {
    const match = nearby(movement, SAME_DAY);
    if (match) settle(movement, match);
    return !match;
  });
  for (const movement of unsure) {
    const match = nearby(movement, NEAR_DAYS);
    if (match && ask({ id: `same ${movement.id} ${match.id}`, kind: 'same-movement', saved: movement, incoming: match })) settle(movement, match);
  }

  return {
    records: [...saved.map((movement) => replacements.get(movement.id) ?? movement), ...unmatched.filter((movement) => !taken.has(movement))],
    unchanged,
  };
}

function hasReference(a: Movement, b: Movement): boolean {
  return (a.reference !== null && a.reference === b.reference) || isStatementNumberOf(a.reference, b.reference) || isStatementNumberOf(b.reference, a.reference);
}
