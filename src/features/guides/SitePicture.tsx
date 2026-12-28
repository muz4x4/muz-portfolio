import type { ReactNode } from 'react';
import { Icon } from '../../ui';
import styles from './guides.module.css';

/** What to tap, as shares of the picture's own width and height, in per cent. */
interface Ring {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * A small piece of another website, cut down to its buttons and menus.
 * Never add one that shows an account, a name, a balance or a stock (CLAUDE.md, section 12).
 */
export function SitePicture({ src, label, size, rings }: { src: string; label: string; size: [width: number, height: number]; rings: Ring[] }) {
  return (
    <span className={styles.picture} style={{ maxWidth: size[0] / 1.5 }}>
      <img src={src} alt={label} width={size[0]} height={size[1]} loading="lazy" />
      {rings.map(({ left, top, width, height }, index) => (
        <i key={left + top} aria-hidden="true" style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` }}>
          {rings.length > 1 && <b>{index + 1}</b>}
        </i>
      ))}
    </span>
  );
}

/** The menus to go through, in order. */
export function MenuPath({ steps }: { steps: string[] }) {
  return (
    <p className={styles.path}>
      {steps.map((step, index): ReactNode => <span key={step}>{index > 0 && <Icon name="next" size={14} weight={3} />}{step}</span>)}
    </p>
  );
}
