import { DriveError, type GoogleDrive } from '../backup';
import type { GoogleSignIn } from './googleSignIn';

/** Keeps this device on the Google account it first synced with. */
export interface DriveAccount {
  /** Throws, as if signed out, when the user has signed in to another account. */
  needSame(): Promise<void>;
  /** What is wrong with the account signed in to, in words for the user. */
  problem(): string | null;
  forget(): void;
}

interface Parts {
  drive: GoogleDrive;
  signIn: GoogleSignIn;
  isOn(): boolean;
  onEmail(email: string): void;
}

export function createDriveAccount({ drive, signIn, isOn, onEmail }: Parts): DriveAccount {
  /** The pass already known to be for this device's account. */
  let checkedToken: string | null = null;
  let wrongAccount: string | null = null;

  /** Another account's Drive looks empty, so syncing there would seem to work while the devices drift apart. */
  async function needSame(): Promise<void> {
    const token = signIn.token();
    if (!isOn() || token === null || token === checkedToken) return;
    const email = await drive.email();
    const expected = signIn.email();
    if (email && expected && email.toLowerCase() !== expected.toLowerCase()) {
      wrongAccount = `You signed in as ${email}, but this device syncs with ${expected}. Nothing was sent. Sign in as ${expected}, or disconnect first if you want to change accounts.`;
      throw new DriveError('signed-out');
    }
    if (email && !expected) {
      await signIn.setEmail(email);
      onEmail(email);
    }
    wrongAccount = null;
    checkedToken = token;
  }

  return {
    needSame,
    problem: () => wrongAccount,
    forget() {
      checkedToken = null;
      wrongAccount = null;
    },
  };
}
