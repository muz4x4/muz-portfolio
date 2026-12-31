import type { Portfolio, Timestamp } from '../domain';
import type { StatementFile } from './importedRecords';
import { judgeStatement, type Doubt } from './judgeStatement';

/** A statement from the inbox that passed every check on its row. */
export interface InboxStatement {
  /** Names it for good, on every device. */
  checksum: string;
  statement: StatementFile;
}

export type InboxState =
  /** Everything on it is in the portfolio. */
  | { is: 'here' }
  /** Dealt with once, and not in the portfolio now: undone, deleted, or left out by the user. */
  | { is: 'left-out' }
  /** Proved, so it can load with nobody looking. `newIds` are the trades and cash lines on it that aren't here yet. */
  | { is: 'ready'; newIds: string[] }
  | { is: 'unclear'; doubt: Doubt }
  /** An older one has to be settled first, or this one's cash can't be checked. */
  | { is: 'behind' }
  /** From an account the user hasn't agreed to. */
  | { is: 'new-account' };

export type InboxItem = InboxStatement & { state: InboxState };

export interface InboxPlan {
  /** Oldest first. */
  items: InboxItem[];
  /** The data once every ready one has loaded. The very same object if there are none. */
  portfolio: Portfolio;
  added: { trades: number; movements: number };
}

interface Known {
  /** Fingerprints of the accounts agreed to. */
  accounts: readonly string[];
  /** Checksums already dealt with. */
  done: readonly string[];
}

/** Sorts the inbox and works out what could load, changing nothing. Each statement builds on the ones before it. */
export function planInbox(portfolio: Portfolio, inbox: readonly InboxStatement[], { accounts, done }: Known, now: Timestamp): InboxPlan {
  let current = portfolio;
  let isHeldUp = false;
  const added = { trades: 0, movements: 0 };

  function stateOf({ checksum, statement }: InboxStatement): InboxState {
    const isKnown = accounts.includes(statement.account);
    if (done.includes(checksum)) return isKnown && judgeStatement(current, statement, now).verdict === 'here' ? { is: 'here' } : { is: 'left-out' };
    if (!isKnown) return { is: 'new-account' };
    if (isHeldUp) return { is: 'behind' };
    const judgement = judgeStatement(current, statement, now);
    if (judgement.verdict === 'here') return { is: 'here' };
    if (judgement.verdict === 'unclear') {
      isHeldUp = true;
      return { is: 'unclear', doubt: judgement.doubt };
    }
    const { plan } = judgement;
    current = plan.portfolio;
    added.trades += plan.addedTrades.length;
    added.movements += plan.addedMovements.length;
    return { is: 'ready', newIds: [...plan.addedTrades, ...plan.addedMovements].map(({ id }) => id) };
  }

  const once = [...new Map(inbox.map((item) => [item.checksum, item])).values()];
  const items = once.sort((a, b) => a.statement.printedAt - b.statement.printedAt || (a.checksum < b.checksum ? -1 : 1)).map((item) => ({ ...item, state: stateOf(item) }));
  return { items, portfolio: current, added };
}
