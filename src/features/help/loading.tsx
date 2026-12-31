import { DataGuides, KeepUpToDate } from '../guides';
import { Illustrated } from './HelpPicture';
import styles from './help.module.css';
import type { HelpSection } from './types';

export const loading: HelpSection = {
  title: 'Loading files',
  lead: <p className={styles.tested}>Tested with IG Australia share trading accounts.</p>,
  topics: [
    ['From IG or Yahoo', (
      <>
        <Illustrated name="load-files" label="The Load files screen">
          <ol className={styles.points}>
            <li>Download your history from their website. The guides below show how, with pictures.</li>
            <li>Tap the gear at the top of Home, then Load files.</li>
            <li>Choose all the files at once, and tap Process.</li>
            <li>Check what it found, and save. Undo takes back the whole load.</li>
          </ol>
        </Illustrated>
        <div className={styles.guides}><DataGuides /></div>
      </>
    )],
    ['Keeping up to date', <KeepUpToDate key="routine" />],
    ['From IG screenshots', (
      <Illustrated name="check-screenshot" label="A made-up screenshot, above what the app read from it">
        <ol className={styles.points}>
          <li>Open each trade in IG so all its details show, and take a screenshot.</li>
          <li>Choose them all at once in Load files. Your device reads them.</li>
          <li>Check each one beside its picture. Only the details are kept, never the picture.</li>
        </ol>
        <p>IG’s next statement or file replaces them with its own record. Photos of a screen are often misread, so use screenshots. The first time needs the internet.</p>
      </Illustrated>
    )],
    ['Statements that load themselves', 'An assistant such as Claude can read IG’s emailed statements and add them to the Statement inbox, a sheet in your Google Drive that isn’t locked. You need your own paid Claude account, and it reads IG Australia’s share trading statements only. Tap the gear, Google Drive, Statement inbox, and How to load statements from email automatically. To load them when you open the app, turn on Load clean statements by themselves. You get a message with Undo. Tap See what changed for each statement’s cash, units and average cost before and after, and everything on it. Later, find it in the Statement inbox, under Done. A statement with a new stock, a new account or cash that doesn’t agree to the cent waits for you there.'],
    ['Loading again later', 'Load any file or statement again, in any order. Trades you already have are skipped, and only new ones are added.'],
    ['When a file and a typed trade differ', 'The file has the final word and replaces what you typed. If the app isn’t sure they’re the same trade, it asks you.'],
  ],
};
