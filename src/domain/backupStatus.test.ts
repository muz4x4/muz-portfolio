import { describe, expect, it } from 'vitest';
import { backupStatus, NEVER_CHANGED, recordBackup, recordChange, shouldRemind, snoozeReminder } from './backupStatus';

const DAY = 86_400_000;

describe('backup traffic light', () => {
  it('is green when nothing has changed', () => {
    expect(backupStatus(NEVER_CHANGED, 1e12)).toBe('backed-up');
  });
  it('is yellow after any change, then red three days after the first one', () => {
    let record = recordChange(NEVER_CHANGED, 10 * DAY);
    record = recordChange(record, 12 * DAY); // A later change must not restart the clock.
    expect(backupStatus(record, 13 * DAY - 1)).toBe('due');
    expect(backupStatus(record, 13 * DAY)).toBe('overdue');
  });
  it('goes green on a backup and stays green while nothing changes', () => {
    const record = recordBackup(recordChange(NEVER_CHANGED, 0), 5, 5);
    expect(backupStatus(record, 100 * DAY)).toBe('backed-up');
  });
  it('stays yellow if something changed while the backup was being saved', () => {
    const record = recordBackup(recordChange(recordChange(NEVER_CHANGED, 0), 20), 10, 30);
    expect(backupStatus(record, 40)).toBe('due');
  });
});

describe('daily reminder', () => {
  const overdue = recordChange(NEVER_CHANGED, 0);
  it('shows once overdue, and again a day after it is acknowledged', () => {
    expect(shouldRemind(overdue, 2 * DAY)).toBe(false);
    expect(shouldRemind(overdue, 3 * DAY)).toBe(true);
    const snoozed = snoozeReminder(overdue, 3 * DAY);
    expect(shouldRemind(snoozed, 3 * DAY + 1)).toBe(false);
    expect(shouldRemind(snoozed, 4 * DAY)).toBe(true);
  });
});
