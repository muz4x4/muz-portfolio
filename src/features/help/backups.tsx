import { Illustrated } from './HelpPicture';
import type { HelpSection } from './types';

export const backups: HelpSection = {
  title: 'Backups and devices',
  topics: [
    ['Backing up to a file', (
      <Illustrated name="backup" label="The Back up screen, with the light yellow">
        <p>Tap the cloud on Home, then Back up to a file. On the share sheet tap Save to Files and pick a folder, such as one in iCloud Drive. Then tell the app it saved. The file can be a few megabytes, because it holds your price history too.</p>
      </Illustrated>
    )],
    ['The backup light', 'Green: nothing has changed since your last backup. Yellow: something has changed. Red: a change has waited 3 days, and you’re reminded daily.'],
    ['Your passphrase', 'The app suggests four words, and you need them to restore. Your device may offer to save them as “Muz Portfolio”. Say yes, and Face ID or your fingerprint can fill them in, also on another device that shares your saved passwords. Keep a second copy, such as on paper. Nobody can recover it for you.'],
    ['Before you use Google Drive', 'Google only lets in people Muz has added. Ask Muz to add you first, and give the address of your Google account. It’s usually Gmail, or another email you already sign in to Google with. A plain Outlook or iCloud address won’t work. Until you’re added, Google refuses the sign-in and nothing is lost. Google also asks everyone to sign in again about every 7 days. Everything else works without it, including backups to a file.'],
    ['Google Drive', 'Tap the gear, then Google Drive. Sign in once, and the app backs up by itself soon after you change something. It keeps the newest 7, one for each day you made changes, plus any you make with Back up now. Stay in the app until that says “Backed up”. Everything is locked with your passphrase first, so Google can’t read it.'],
    ['Restoring', 'Tap the gear, then Restore. Pick a backup from Google Drive, or a file, and type its passphrase if asked. You see what’s in it before anything is replaced, with a warning if it’s older than what’s here. Your chart options come back too. Price keys aren’t in backups, so add those again. While Google Drive is connected, a restore changes every synced device.'],
    ['A second device', 'Connect both to the same Google Drive with the same passphrase. Changes reach the other device within about half a minute while both are open. Without Drive, back up on one and restore on the other.'],
    ['The sync words on Home', 'Synced means both match. Offline catches up by itself. Sign in means Google wants you to sign in again, so tap it. The app asks you too, at most once a day if you put it off. Update needed means another device has a newer version of the app, so update this one to keep syncing. To check means you changed the same thing on two devices, so tap it and pick the right one.'],
    ['If you leave part way', 'Nothing is lost, and half a backup is never kept. A Google Drive backup starts again when you come back. For a file, tap Finish backup and say whether it saved.'],
    ['Old backup files', 'The app can’t delete files in iCloud Drive. Clear out old ones yourself.'],
  ],
};
