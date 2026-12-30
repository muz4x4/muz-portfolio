import { Illustrated } from './HelpPicture';
import styles from './help.module.css';
import { CHANGE_TIMES } from '../insights/insightsPrompt';
import type { HelpSection } from './types';

export const insights: HelpSection = {
  title: 'Insights',
  lead: <p className={styles.tested}>You need your own paid Claude account, and Google Drive connected to this app. The app itself is still free.</p>,
  topics: [
    ['What it looks like', (
      <Illustrated name="insights" label="Insights: how your shares went, and the biggest moves">
        <p>A short read on how the US market went overnight, the biggest moves in what you hold and watch and why, the biggest stories, and what’s coming up. Every line starts closed. Tap one for more, and a link to the story.</p>
        <p>To see one now, open the demo from Settings and tap Insights at the top of Home. Your own Insights button shows there once you’ve set it up.</p>
      </Illustrated>
    )],
    ['How it works', (
      <ol className={styles.points}>
        <li>While you use it, the app keeps a plain list of what you hold and watch in your Google Drive.</li>
        <li>At the times you choose, your own Claude reads that list, looks up prices and news, and writes a new one to a sheet in your Drive.</li>
        <li>When you open the app, it gets the newest. The Insights button turns green when there’s one you haven’t read, and grey once you have.</li>
      </ol>
    )],
    ['Set it up', (
      <ol className={styles.points}>
        <li>Connect Google Drive, if you haven’t: tap the gear, then Google Drive.</li>
        <li>On that same screen, tap Insights.</li>
        <li>Tap Turn on Summary for Claude, so it knows what you hold and watch.</li>
        <li>Tap Make the sheet. The app makes a sheet called Insights in your Drive.</li>
        <li>In Claude, open Settings, then Connectors, and connect Google Drive and Google Sheets.</li>
        <li>Back in the app, keep the suggested times or choose your own, then tap Copy the words for Claude. Paste them into a new chat in Claude and send them.</li>
        <li>Claude asks you to approve one scheduled task. Tap Schedule. It shouldn’t open any web pages in that chat. If it does, stop it.</li>
        <li>Claude gives you a link to the task. Open it and check its connectors. It needs only Google Drive and Google Sheets, so remove any others, such as your email. It reads web pages, and one could try to mislead it, so it should reach as little as possible.</li>
        <li>Tap Run now for the first one. If it asks to use your Drive or your sheet, choose to always allow it, so the scheduled runs don’t stop and wait.</li>
        <li>Paste the same link in the app, under Save the link to your task.</li>
        <li>In a few minutes, open Insights from Home to read it.</li>
      </ol>
    )],
    ['One stock at a time', 'When the newest Insights says something about a stock, its own screen has an Insights button above the graph, at the right. Tap it to read only the parts about that stock: why it moved, and any story that names it. The app looks for the stock’s ticker or company name in the words, so it can miss a story that uses another name. All Insights opens the whole page.'],
    ['Get a new one now', (
      <>
        <p>Handy when something jumps or drops, such as Bitcoin. It works at any time, weekends too.</p>
        <ol className={styles.points}>
          <li>Open Insights and tap New Insights now. It’s at the top when the last one is over an hour old.</li>
          <li>Your task opens in Claude. Tap Run now, then come back to the app yourself.</li>
          <li>The Insights button is yellow while the app waits. That takes a few minutes. When it’s ready the button turns green, and a message pops up if you’re still in the app.</li>
        </ol>
        <p>The app can’t start Claude itself, or see how it’s going. After 20 minutes it says that none came.</p>
      </>
    )],
    ['Ask for what you want', (
      <Illustrated name="insights-wishes" label="Guide my Insights, with a box for what you want">
        <p>Under what you’re reading, tap Guide my Insights. It’s also in the gear, Google Drive, Insights. Say what to cover, what to skip and how long to make it, then tap Save. The next one written uses it. Reset goes back to the standard version.</p>
        <p>It changes what Claude writes about, not when it runs or how the page is laid out.</p>
      </Illustrated>
    )],
    ['When it’s written', (
      <>
        <p>You choose. The setup suggests two times for where you live: one while the US market is still open, and one after it closes. In Brisbane that’s 4:15 and 7:15 am, from Tuesday to Saturday. The US changes its clocks in March and November, so the second time is late enough all year.</p>
        <p>To change the times later, send Claude this in a new chat, with your own times: “{CHANGE_TIMES}”</p>
        <p>The schedule writes nothing on a US public holiday, so the last one stays, with its date. Each run uses some of your Claude allowance, whether you read it or not, so fewer times cost less.</p>
      </>
    )],
    ['How far to trust it', 'Claude writes it from news pages, so it can be wrong. The app refuses one whose figures don’t add up, but it can’t check the prices or the reasons. It uses what you held when you last opened this app, and says when that was. It isn’t financial advice.'],
    ['Who can read it', 'The sheet and your guide aren’t locked. Google, and anything you let into your Drive, can see which stocks you hold, what they’ve gained or lost, and what you watch. To stop, delete the task in Claude, turn off Show Insights on Home, and delete the sheet in your Drive.'],
  ],
};
