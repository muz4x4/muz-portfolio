import type { DriveProblem } from '../backup';
import type { DriveStatus } from './driveState';
import type { SignInProblem } from './googleSignIn';

/** What to tell the user, in words they can act on. */
export const SIGN_IN_PROBLEMS: Record<SignInProblem, string> = {
  cancelled: 'You didn’t finish signing in to Google, so nothing was connected.',
  'no-permission': 'Google didn’t give the app permission to keep its own files. Sign in again and leave that box ticked.',
  'needs-user': 'Google wants you to sign in again.',
  refused: 'Google refused the sign-in. Try again in a few minutes.',
};

export const DRIVE_PROBLEMS: Record<Exclude<DriveProblem, 'signed-out' | 'unreachable'>, string> = {
  full: 'Your Google Drive is full. Free some space, then sync again.',
  gone: 'A file in Drive was removed. Sync again to put it back.',
  busy: 'Google Drive is busy. The app will try again by itself.',
  refused: 'Google Drive refused. Disconnect, then connect again.',
};

export const STATUS_PROBLEMS: Partial<Record<DriveStatus, string>> = {
  'sign-in': 'Sign in to Google again first.',
  offline: 'You’re offline. Try again when you’re connected.',
  'old-version': 'Another device has a newer version of the app. Update this one to keep syncing.',
  passphrase: 'Type the passphrase you use on your other device first.',
};

export function wordsFor(reason: DriveProblem): string {
  if (reason === 'signed-out') return STATUS_PROBLEMS['sign-in'] ?? '';
  if (reason === 'unreachable') return STATUS_PROBLEMS.offline ?? '';
  return DRIVE_PROBLEMS[reason];
}

export function textOf(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong with Google Drive.';
}
