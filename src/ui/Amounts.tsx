import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import styles from './controls.module.css';

const COUNTRY = /\b(US|A|C)(?=\$)/;

/**
 * Shows the letters of US$, A$ and C$ small, with the $ as large as the figure. The shared rows, messages
 * and headings do this to their own text, so only text placed straight into a screen needs it.
 */
export function Amounts({ children }: { children: ReactNode }): ReactNode {
  return Children.map(children, (child) => {
    if (typeof child === 'string') return COUNTRY.test(child) ? <span>{shrinkCountries(child)}</span> : child;
    if (isValidElement<{ children?: ReactNode }>(child) && child.type === Fragment) return <Amounts>{child.props.children}</Amounts>;
    return child;
  });
}

function shrinkCountries(text: string): ReactNode[] {
  // Splitting on a group keeps it, so every second part is a country.
  return text.split(COUNTRY).map((part, index) => (index % 2 === 1 ? <span key={index} className={styles.country}>{part}</span> : part));
}
