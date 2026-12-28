import styles from './guides.module.css';

/** The routine after the first load. Shown on Load files and in Help, so both say the same. */
export function KeepUpToDate() {
  return (
    <ul className={styles.routine}>
      <li><strong>When IG emails a daily statement,</strong> save the PDF or copy it, then choose or paste it on Load files. Several at once is fine.</li>
      <li><strong>Every month or so,</strong> tap Update from IG and load the Transactions and Trade history files. They have the final word, fill any gaps, and add nothing twice.</li>
      <li><strong>After you sell,</strong> use those two files. The app can’t read a sale or a deposit from a statement yet, and says so.</li>
    </ul>
  );
}
