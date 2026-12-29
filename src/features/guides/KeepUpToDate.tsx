import styles from './guides.module.css';

/** The routine after the first load. Shown on Load files and in Help, so both say the same. */
export function KeepUpToDate() {
  return (
    <ul className={styles.routine}>
      <li><strong>The day you trade,</strong> open each trade in IG so all its details show, take a screenshot, then choose them all on Load files. IG’s next statement or file replaces them with its own record.</li>
      <li><strong>When IG emails a daily statement,</strong> save the PDF or copy it, then choose or paste it on Load files. Several at once is fine.</li>
      <li><strong>Every month or so,</strong> tap Update from IG and load the Transactions and Trade history files. They have the final word, fill any gaps, and add nothing twice.</li>
    </ul>
  );
}
