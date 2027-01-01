import type { HelpSection } from './types';

export const privacy: HelpSection = {
  title: 'Your data and privacy',
  topics: [
    ['Where your data is', 'Only on this device, unless you connect Google Drive, which holds a locked copy. The Statement inbox, if you make one, is a sheet in your Drive that isn’t locked. Neither are the Summary for Claude and the Insights sheet, if you turn them on.'],
    ['Ask Claude about your portfolio', 'Summary for Claude keeps a plain text file in your Google Drive with what you hold, what it’s worth, your cash, your profit and your watchlist, so an assistant you’ve connected to your Drive can answer questions about it. It’s off until you turn it on: tap the gear, Google Drive, then Summary for Claude. The file isn’t locked, so Google and anything you let into your Drive can read it. It never holds your assets, trades, price keys or passphrase. Turning it off moves the file to your Drive’s bin.'],
    ['How it can be lost', 'Removing the app from your Home Screen, clearing browser data or losing the device can delete everything for good, unless you have a backup. So back up first.'],
    ['What the price companies see', 'Your internet address and the tickers you follow or search for, linked to the email you signed up with if you use a price key. Never how many you hold, what you paid or who you are from this app.'],
    ['Wrong or late prices', 'Prices can be wrong or late. The app never trades, and nothing here is financial advice.'],
    ['What’s left out', 'Tax and debts. Dividends, and fees not part of a trade, count in your total profit on Home when they come from a file or you type them. A dividend counts in its share’s profit too, when the file names a share the app knows.'],
  ],
};

export const problems: HelpSection = {
  title: 'When something’s wrong',
  topics: [
    ['No prices or graphs', 'Tap the gear, then Price keys, and check both keys are saved. US stocks move little outside market hours. If the note on Home says you’re offline, the last known prices show until you’re back.'],
    ['Offline', 'The app opens with the last known prices and every change is saved on this device. Prices and any sync catch up when you’re back online.'],
    ['A statement won’t paste', 'Some phones and tablets don’t let a web app take a pasted file. In Mail, press and hold the attachment, save it to Files, then tap Choose files.'],
    ['My figures don’t match IG', 'Compare your cash first, then use IG check. If units differ, a trade is missing, so load newer files. Your profit figures explains why the profit differs even when everything is right.'],
    ['I forgot my passphrase', 'Nobody can recover it, and backups locked with it can’t be opened. While the app still opens, your data is safe on this device. Set a new passphrase, then make a new backup.'],
    ['A new version hasn’t arrived', 'New versions download by themselves, and the app switches when you open it, come back to it, or haven’t touched it for 10 seconds. It waits if you’re in the middle of something, or can still undo a change. A message then says what to finish. When the version on Home turns blue, tap it to choose Update or Later. If it gets stuck, the app opens itself again after a minute or so, and Home says what’s happening. If that doesn’t help, tap the version on Home if it says ready. Otherwise close the app fully, by swiping it away in the app switcher, and open it again.'],
    ['The app is empty, or looks wrong', 'Don’t clear any data or remove the app. Check you opened it from the same icon as before, because Safari, Chrome and the Home Screen icon can each keep their own copy. If it opens at Get your data back, see below.'],
    ['Get your data back', 'The app opens here if your saved data is damaged. Nothing has been deleted. Bring back the copy in Google Drive, or a backup. The app also keeps the damaged data on this device.'],
  ],
};
