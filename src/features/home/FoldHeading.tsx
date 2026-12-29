import { Icon } from '../../ui';
import styles from './home.module.css';

/** A list's heading, which folds the list away or opens it again. */
export function FoldHeading({ isOpen, onToggle, children }: { isOpen: boolean; onToggle: () => void; children: string }) {
  return <h2 className={styles.fold}><button type="button" aria-expanded={isOpen} onClick={onToggle}><Icon name="next" size={18} />{children}</button></h2>;
}
