# Backup, restore, sync and updates

Part of the project brief, [CLAUDE.md](../CLAUDE.md), which says what VERIFIED, DOCUMENTED and UNVERIFIED mean. Section numbers are the brief's.

## Every backup
1. The user picks where backups go: **a file on the device** (including iCloud Drive) or **Google Drive**. One button then does the job.
2. Everything is encrypted on the device first, with the browser's built-in Web Crypto and a passphrase the user chooses. Both places get the same file, and either can be restored.
3. A forgotten passphrase cannot be recovered. Say so when it is set.
4. Backups also hold the choices, such as chart options, each with the time it changed. Changing one doesn't make a backup due. It goes with the next one.
   - Restoring a backup from before 0.27.0, or one without cash rules, keeps the ones on the device. So does one from before 0.38.0 with the amount planned on Cash and shares.
   - Backups and devices from before 0.23.0 can hold price alerts, which are gone. `readChoices` leaves them out and `listChoices` never sends them, so an older device keeps its own until it updates. Alerts already saved on a device stay there unused (`priceAlerts` in its settings), in case the release is rolled back.
5. A file backup also holds the daily prices, compressed and sealed apart from the rest (`history` in the same file), so an older version still opens it and damaged prices never stop a restore. Prices seen during the day are left out.
6. Leaving or closing the app never leaves half a backup. `unfinishedBackup` remembers one that began. A Drive backup starts again by itself, saying so. For a file, one Finish backup button leads back to "Did it save?". The light changes only when a backup is complete.
7. File names hold the local date and time, for example `portfolio-2026-01-31-0915.backup`.

## Backup to a file, including iCloud Drive
1. The button opens the iPhone or iPad share sheet. The user taps Save to Files and picks a folder. One in iCloud Drive can also be opened on their other devices. No account with us or Google is needed.
2. Where sharing files is not available, download the file instead.
3. **The app cannot tidy this folder.** A web app cannot see or delete files there, so keeping only 7 is up to the user. The help says so.
4. **The app cannot tell whether the file was really saved.** Ask "Did it save?" and turn the light green only on a yes. If the user cancels, nothing changes.
5. Restore opens the file picker, and the user chooses the file.
6. DOCUMENTED: sharing must start from a tap, and browsers limit which file types can be shared. UNVERIFIED on iPhone: whether encrypting first uses up the tap, and whether the `.backup` ending is accepted. If not, prepare the file first and offer a second tap, or change the ending.

## Backup to Google Drive
1. Keep the newest 7. Delete the oldest only after the new upload is confirmed, and only files this app made. They go to the Drive bin.
   - A job the user starts (back up, connect, restore) goes through `useDriveJob`, with a progress bar and a warning not to leave the app. Back up now shows it in the button's own place, so it can't be missed; the others use a window. Automatic backups and syncs show only on the sync status (owner, 29 December 2026).
   - The app backs up by itself about 20 seconds after a run of changes. A later automatic backup on the same day replaces the earlier one, so 7 reach back 7 days of changes. One made with the button is never replaced this way.
2. Use Google's `drive.file` permission, which covers only files the app created. Give the app its own OAuth client ID, limited to the Pages address.
3. Sign in by redirect, without loading Google's script (see Privacy). VERIFIED on a real iPhone and iPad (owner, 29 December 2026).
4. Google sign-in in a browser app is short-lived, so expect to be asked again.

## Google sign-in for other users
Everyone who uses the app at the owner's address signs in through one Google project that the owner owns. Each user's backups go to their own Drive, and the owner cannot see them.

- DOCUMENTED: `drive.file` is a non-sensitive permission, so it avoids Google's review for sensitive access and its 100-user limit on unapproved apps.
- DOCUMENTED: while the project is in **Testing**, only 100 named people can sign in, they see a warning, and access lapses after 7 days. **The project stays in Testing** (owner, 29 December 2026), because there is no support email. So people ask the owner to add their Google account first, and the Help says so. Opening it to everyone means switching to **In production**.
- DOCUMENTED: until Google verifies the app's branding, the sign-in screen shows only the web address, not the app's name or logo. Verification needs a home page and a privacy policy on a domain the owner has verified. They are `public/about.html` and `public/privacy.html`. Correct the policy in the same release as any change to what leaves the device.
- DOCUMENTED: **the sign-in screen shows a support email address to every user.** It must be the owner's Google account or a Google Group they manage.
- UNVERIFIED: whether Google accepts a `github.io` address for branding, and whether unverified branding shows users a warning with this permission.
- Whatever happens with Google, backup to a file must work without it.

## Traffic light on the backup button
- **Green:** nothing has changed since the last backup.
- **Yellow:** something has changed.
- **Red:** a change has gone 3 days without a backup.

A change means a position, cash, asset, watchlist or setting. Price movements do not count.

## Restore
1. From Google Drive, list the backups by date and let the user pick one. From a file, open the file picker.
2. Decrypt and check it fully before touching current data. Then replace everything or nothing.
3. Older backup formats must always open.
4. Warn when the last change here is newer than the last change in the backup, and show both times.

## Two devices
**Without Google Drive,** each device holds its own copy and nothing syncs by itself. Moving data means backing up on one and restoring on the other. Warn before restoring over changes that are not backed up.

**With Google Drive** (0.6.0), devices sync through it. The owner agreed the rules on 27 December 2026 and asked for it to work like Cadence (`muz4x4/Cadence`), improved where something is more reliable, secure or faster.

Rules:
1. Fetch anything newer when the app opens, on returning to it, and just before a change is made, if online. Send each change about a second after it is saved.
2. Merge record by record, never file by file. The latest change to a record wins, without asking. A deletion is a change too.
3. A trade that reached both devices is one trade. ISIN + reference identifies it, or the reference alone.
4. Never overwrite newer data.
5. Ask the user only when it is unclear, such as the same record changed on both devices since they last matched, or a merge that would sell more than is held. Until answered, keep both versions.
6. Offline, changes are saved on the device as usual and merged on reconnecting. The app tries to reach Drive whatever the device says about its connection, because an iPhone can go on saying it is offline (31 December 2026). What the device says is used only to choose words.
7. If the saved data can't be read, sync stops until a good copy is loaded.

Kept from Cadence: a change time on every record, one sync at a time with later requests joined into one more run, a tiny version check before any download, sign-in by redirect with `drive.file`, and a sync status on the main screen.

Different from Cadence, and why:

| Cadence | Here | Why |
| --- | --- | --- |
| One shared file that every device writes | One file per device, written only by that device. Each reads the others' files and merges them | Two devices saving at the same moment cannot overwrite each other |
| Plain JSON | Encrypted like every backup, with the same passphrase on each device | Google never sees holdings or values |
| A clash means both changed since this device's last sync, by the clock | A clash means both differ from the copy last merged, which is kept on the device | Does not depend on two clocks agreeing |
| Checks every 2 seconds | Checks at the moments in rule 1, and about every 30 seconds while open | Saves battery and data |

**Sync status on Home,** beside the version, with the same words as Cadence: Synced (with how long ago), Saving, Syncing, Sign in, Offline, Sync problem. "Passphrase", "1 to check" and "Update needed" are extra. Tapping it syncs, or opens the fix. It does not appear until Drive is connected. The backup light stays, because a sync copies mistakes too and is not a backup.

How it works:
1. `src/domain/merge.ts` holds the rules, and `src/services/driveSync.ts` runs them. Their helpers sit beside them, as `mergeParts.ts`, `mergeTwins.ts` and the other `drive*.ts` files. Every device that merges the same copies, in any order, must end up the same. A test makes random edits on three devices to prove it, so extend that test with every new kind of record.
2. `PortfolioStore` writes the times of trades, movements and the watchlist into `changes`. What those can't show, such as an undone cash balance, goes in the `sync` record saved beside the portfolio. A new field in the portfolio needs a rule in `merge.ts`, or it is lost in a merge.
   A split is a record like a trade. One stock's splits within 7 days of each other, from two devices, are the same split. If their sizes differ, the user is asked. Data format 5 (0.17.0) added splits, and older versions ask to be updated.
   Format 6 (0.18.0) added assets, each valuation a record of its own, and their order. Saving a valuation also counts as a change to its asset. So if one device deletes an asset while another values it, the user is asked, and nothing is lost by itself. Deleting an asset leaves its valuations in the data, in no total and on no screen, so that Undo or that answer brings the asset back whole.
3. The broker's own record outranks a typed copy of the same trade, and a statement's short copy.
4. Undo can't cross a merge, or it would take back the other device's work.
5. **Restoring while connected** applies the backup as new changes on every device, because merging would bring the newer records straight back.
6. All devices share one passphrase. After it is changed on one, the others ask for the new one before they sync. A file still locked with an older one, left by a device no longer used, is read once and then passed over. After an update, every other device's copy is read once more, because the version before it may have left out something it didn't know, such as a new choice (`mergedWith`).
7. A device that already has data is asked whether to use Drive's copy or combine both.
8. Daily prices have one shared file in Drive (`Price history`), compressed and encrypted. Any device adds its newer days, about once a day, after everything else. It never shows as a sync problem. Each device still asks Twelve Data for each stock once a day unless another has already shared that day's prices.
9. The sign-in lasts about an hour. The app renews it by going to Google and straight back, only when nothing is half done. When only the user can renew it, a window asks them to (`SignInReminder`; owner, 31 December 2026), because the yellow Sign in on Home was easy to miss. It waits while leaving would lose anything, lets a new version go first, and never holds one up (`mayClose`). Put off, it stays away for a day.
10. When another device has a newer version whose data this one can't read, `OldVersion` says so on Home and the Google Drive screen, with a button to update (owner, 29 December 2026). This device still sends its own changes and makes backups. When Google wants a new sign-in, every screen that uses Drive shows it with `DriveProblem`.
11. After each sign-in the app checks that it is still the same Google account, and sends nothing if it isn't. If its own file or the folder has been deleted or binned, it makes a new one before it says Synced.
12. VERIFIED on a real iPhone and iPad with real Google Drive, version 0.6.8 (owner, 29 December 2026): a restore from Drive on one and setup on the other, matching totals, cash changed on each reaching the other, and an interrupted backup starting again. So `drive.file` does list files made on another device. UNVERIFIED: the quiet renewal of the sign-in.
13. **Saves to the device have a time limit** (`saveLimit.ts`). An iPad showed Sync problem with only "AbortError", then for 9 minutes nothing synced and an update was told a sync was running (1 January 2027). "AbortError" is the text of the storage library, `idb`, when the browser cancels a save, not of a lost connection. Every request to Google already had a limit, and saves had none, so one that never ended kept the sync running for ever. After 15 seconds awake the app now stops waiting, and later saves fail at once. If the portfolio's own save got stuck, nothing more is saved until the app is reopened, because that save might still go in and be newer than what is on screen. A sync's record that is only cut short is tried once more (`keepRecord`), and `textOf` puts any browser error in plain words. UNVERIFIED: why the iPad's storage stopped answering. Safari's engine cancels saves when it pauses an app, which fits. Closing the app fully and opening it again should clear it.

## Version and update
1. Show the version number. Keep it in one place.
2. New versions download by themselves. The app then switches by itself, with no tap: when it is opened, comes back from the background, or hasn't been touched for 10 seconds, but never while anything is saving, syncing, backing up, typed, or could still be undone (owner, 29 December 2026; `whatHolds` in `resting.ts`). Any screen is safe unless it is listed there as holding work, and a test asks about each new screen, because one left off the old list of safe screens held an update for ever (30 December 2026). When something the user can act on holds it, Home says what (`UpdateWaiting`). A pop-up says it too, over whatever screen is open, once the user has paused for 10 seconds (`HeldUpdate`; owner, 1 January 2027, as in Muz Core). It names what to finish, and after Later it stays away for an hour. It never covers the ticker, which is left on to be read from a distance. A slider holds nothing, because what it is moved to is saved at once, and the statement inbox only while a statement is being loaded. The version on Home changes colour when one is ready. Tapping it asks there, Update or Later, and says if a sync is running or something could still be undone (`UpdatePrompt`; owner, 29 December 2026). It suggests a backup first unless the light is green. A stalled download is dropped and tried again (`public/worker-fetch.js`), because one that hangs would hold up every later version. An iPhone that has put the app to sleep can also cut it off from the download or the new version, and closing the app was the only way out (owner, 29 December 2026). So after a minute with no end, or 3 seconds when a new version doesn't take over, the app opens itself again at the next quiet moment, at most once every 10 minutes (`updates.ts`). Each check also reads `version.json`. If that is newer and the browser brings nothing, the app counts the version as ready and opens itself again once. Still on the old one, tapping Update removes the service worker and loads the app from its address, which leaves saved data alone (after an iPad stayed on 0.16.0, 29 December 2026). A download that never ends can't be helped that way, because it holds up every later version, and removing the service worker too (seen in Chromium, 31 December 2026, after an iPhone sat on Getting update). That iPhone opened the new version at once when closed and reopened, so it had probably arrived without the page noticing. The page therefore also asks the worker in use whether one is waiting, and switches through it. The worker counts a download as failed after 90 seconds in which nothing arrives, and the app then tries again. If the download is still going after the app has opened itself again, Home says at once to close the app fully (`SlowUpdate`). A lapsed Google sign-in never holds an update (owner asked, 31 December 2026, after signing in on an iPad seemed to free one; a test proves it). Signing in leaves the app and comes back, which reopens it, and that probably freed it. Whatever the cause, Home says so once a version has been ready for a minute without taking over (`isOverdue`). That iPhone cause is UNVERIFIED: it fits what was seen, and can't be made to happen here.
3. An update never loses data. Test it with data saved by the previous version.
4. **Files of two versions are never stored together.** Just after a release GitHub can still hand out the page of the version before. Stored with the new files, that page asked for a script that was gone, and the app stayed black until a later version (made to happen in Chromium, 31 December 2026). Each stored file now has a checksum (`withChecksums` in `vite.config.ts`), and `public/worker-fetch.js` refuses the whole version if one doesn't match, so the version in use stays. If the version stored before can't open, the next one takes over by itself.
5. **The app never opens blank.** `public/start-help.js` runs before the app and needs none of its files. If the app's script can't load, it fetches a fresh copy once by itself, then shows a message with **Open again**. It never touches saved data.
6. These came from Muz Core, so fix a fault there too.
