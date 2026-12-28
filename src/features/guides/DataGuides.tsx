import { Icon } from '../../ui';
import { IgGuide } from './IgGuide';
import styles from './guides.module.css';
import { YahooGuide } from './YahooGuide';

const GUIDES = [
  { title: 'Get your files from IG', Guide: IgGuide },
  { title: 'Get your file from Yahoo Finance', Guide: YahooGuide },
];

/** Every guide, each closed until it is wanted. */
export function DataGuides() {
  return (
    <div className={styles.guides}>
      {GUIDES.map(({ title, Guide }) => (
        <details key={title}>
          <summary>{title}<Icon name="next" size={18} weight={2.5} /></summary>
          <Guide />
          <p className={styles.lead}>
            Files on a computer but the app on your phone? Put them in iCloud Drive, or another folder both can open, and choose them from there. Loaded files are read on your device and never sent anywhere.
          </p>
        </details>
      ))}
    </div>
  );
}
