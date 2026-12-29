import { describe, expect, it } from 'vitest';
import { EMPTY_PORTFOLIO } from '../domain';
import { backupFileName, openBackup, sealBackup } from './backupFile';
import { BackupError, createLock } from './envelope';

const portfolio = { ...EMPTY_PORTFOLIO, cashEntries: [{ id: 'a', balance: 1234, enteredAt: 1, note: 'Made-up note' }] };
const passphrase = 'four made up words';
const FEW = 1_000; // Real backups use far more. This only keeps the tests quick.

async function seal() {
  return sealBackup({ portfolio, choices: null, createdAt: 1_767_000_000_000, appVersion: '0.1.0' }, await createLock(passphrase, FEW));
}

describe('backup file', () => {
  it('opens with the same passphrase', async () => {
    const opened = await openBackup(await seal(), passphrase);
    expect(opened).toMatchObject({ portfolio, createdAt: 1_767_000_000_000, appVersion: '0.1.0' });
  });

  it('shows nothing of its contents', async () => {
    const text = await seal();
    expect(text).not.toContain('1234');
    expect(text).not.toContain('Made-up');
    expect(text).not.toContain('cashEntries');
  });

  it('never repeats, so two backups of the same data differ', async () => {
    const lock = await createLock(passphrase, FEW);
    const contents = { portfolio, choices: null, createdAt: 1, appVersion: '0.1.0' };
    expect(await sealBackup(contents, lock)).not.toBe(await sealBackup(contents, lock));
  });

  it('refuses a wrong passphrase', async () => {
    await expect(openBackup(await seal(), 'something else')).rejects.toThrow(/passphrase/);
  });

  it('refuses a damaged file', async () => {
    const file = JSON.parse(await seal()) as { data: string };
    file.data = `${file.data.slice(0, -8)}AAAAAAA=`;
    await expect(openBackup(JSON.stringify(file), passphrase)).rejects.toThrow(BackupError);
  });

  it.each(['', 'hello', '{}', '[]', '{"app":"another-app","fileVersion":1}'])('refuses a file that is not a backup: %s', async (text) => {
    await expect(openBackup(text, passphrase)).rejects.toThrow(/isn’t a backup/);
  });

  it('says so when a newer app made the file', async () => {
    const file = { ...(JSON.parse(await seal()) as object), fileVersion: 99 };
    await expect(openBackup(JSON.stringify(file), passphrase)).rejects.toThrow(/newer version/);
  });

  it('is named by local date and time', () => {
    expect(backupFileName(new Date(2026, 0, 31, 9, 5).getTime())).toBe('portfolio-2026-01-31-0905.backup');
  });

  /** Made by version 0.1.0 with invented data. Never replace it: later versions must always open it. */
  it('opens a file made by version 0.1.0', async () => {
    const { default: file } = await import('./fixtures/backup-0.1.0.json');
    const opened = await openBackup(JSON.stringify(file), passphrase);
    expect(opened.portfolio.cashEntries[0]?.balance).toBe(1234);
  });
});
