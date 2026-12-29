import type { ReactNode } from 'react';
import styles from './help.module.css';
import sizes from './pictures/sizes.json';

export type PictureName = keyof typeof sizes;

const FILES = import.meta.glob<string>('./pictures/*.webp', { eager: true, import: 'default', query: '?url' });

/** One of the app's own screens, with made-up data. `npm run pictures` takes them all again. */
export function HelpPicture({ name, label }: { name: PictureName; label: string }) {
  const [width = 0, height = 0] = sizes[name];
  // The size is given so the page doesn't move under a heading that was jumped to.
  return <img className={styles.picture} data-wide={width > 780} data-strip={height < 200} src={FILES[`./pictures/${name}.webp`]} alt={label} width={width} height={height} loading="lazy" />;
}

/** A picture with its words: under it on a phone, beside it where there is room. */
export function Illustrated({ name, label, children }: { name: PictureName; label: string; children: ReactNode }) {
  return <div className={styles.illustrated}><HelpPicture name={name} label={label} /><div>{children}</div></div>;
}
