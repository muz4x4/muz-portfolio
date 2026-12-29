# Moving to portfolio.muz-apps.com

Part of the project brief, [CLAUDE.md](../CLAUDE.md), which says what VERIFIED, DOCUMENTED and UNVERIFIED mean.

**Why:** a browser keeps saved data by address, and all of Muz's apps share `muz4x4.github.io`. A fault in one could read another's data. At its own address, only this app can read its data.

## What happens when the address changes
1. GitHub sends every request for the old address to the new one (its guide doesn't say so, but this is how it is known to behave), so nothing can be published at the old address any more. The moved notice must already be in the copy each device has.
2. An installed copy keeps opening at the old address, with its data, because its service worker holds every file. A service worker can't be updated through a redirect, so it stays on its last version. `updates.ts` must also ignore a version number that comes through a redirect. Otherwise it would drop the stored files to get that version, and the old data would be out of reach. VERIFIED in Chromium by `e2e/move.spec.ts`, which GitHub also runs in WebKit. UNVERIFIED on a real iPhone or iPad.
3. The data doesn't move. It stays under the old address until the user removes the icon or clears the browser's data.
4. **If an old copy won't open,** remove the custom domain in the repo's Pages settings. The old address then serves the app again, and its data is still there.
5. Not in a backup, so set up again: price keys, the Google sign-in, and the passphrase that a password manager filed under the old address.

## How the app helps
- `src/services/move.ts` looks for the app at the new address, only from the old one. Until it answers, nothing shows. Then Home shows the steps (`MovedNotice.tsx`).
- One build works at both addresses, because Vite's `base` is relative.
- Google Drive's permission belongs to the Google project, not the address, so with the same client ID the new copy should see the same backups. UNVERIFIED.

## The order
1. Release the version with the notice, and check that every device shows it on Home.
2. Verify the domain with GitHub. In Cloudflare, add a CNAME record from `portfolio` to `muz4x4.github.io`, set to **DNS only** so that GitHub can get its certificate. GitHub's guide does step 5 first, to stop someone else claiming the name. Verifying the domain covers that, and this order means the old address never points to one that doesn't exist yet.
3. In Google's console, add the new origin `https://portfolio.muz-apps.com` and redirect address `https://portfolio.muz-apps.com/`. Keep the old ones.
4. On every device, find the passphrase, sync, and make a backup to a file as well as to Drive.
5. In the repo's Pages settings, enter the custom domain, and wait for the certificate. Then tick Enforce HTTPS. Nobody should use the new address before that.
6. On one device, check that the old icon still opens. Then install from the new address, restore, add the price keys and compare. Do the next device only when the first matches.
7. Once every device matches, remove the old icons, clear the old address's data for this app, and take the old address out of Google's console.

## After the switch
Change the links to the app in the README, the Muz Apps page (`muz4x4/muz-apps`) and Google's Branding page. Other users move when they see the notice, so leave the notice and the old Google address in place while anyone may still need them.
