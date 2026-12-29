import type { DriveState } from '../../services';

const MINUTE = 60_000;

/** The sync in a word or two, for the top of Home. */
export function describeSync({ status }: DriveState, questions: number): string {
  if (questions > 0 && (status === 'synced' || status === 'saving' || status === 'syncing')) return `${questions} to check`;
  return { synced: 'Synced', saving: 'Saving', syncing: 'Syncing', 'sign-in': 'Sign in', offline: 'Offline', problem: 'Sync problem', passphrase: 'Passphrase', 'old-version': 'Update needed' }[status];
}

export function describeAge(time: number | null, now: number): string {
  if (time === null) return 'not yet';
  const minutes = Math.floor((now - time) / MINUTE);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  return `${days} ${days === 1 ? 'day' : 'days'} ago`;
}
