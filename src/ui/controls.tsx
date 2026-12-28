import { useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';
import styles from './controls.module.css';
import { Icon, type IconName } from './Icon';

function classes(...names: (string | false | undefined)[]): string {
  return names.filter(Boolean).join(' ');
}

type ButtonLook = 'primary' | 'light' | 'plain' | 'raised' | 'link' | 'danger';

export function Button({ look = 'primary', ...rest }: { look?: ButtonLook } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...rest} className={classes(styles.button, styles[look])} />;
}

export function IconButton({ icon, label, isFilled = false, isLarge = false, ...rest }:
  { icon: IconName; label: string; isFilled?: boolean; isLarge?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" aria-label={label} {...rest} className={classes(styles.iconButton, isFilled && styles.filled, isLarge && styles.large)}>
      <Icon name={icon} size={isLarge ? 28 : 22} />
    </button>
  );
}

export function Segments<T extends string>({ options, value, onChange, label }:
  { options: readonly { value: T; text: string }[]; /** Null when nothing is chosen yet. */ value: T | null; onChange(value: T): void; label: string }) {
  return (
    <div className={styles.segments} role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option.value} type="button" className={styles.segment} aria-pressed={option.value === value} onClick={() => onChange(option.value)}>
          {option.text}
        </button>
      ))}
    </div>
  );
}

export function ScreenHeader({ title, subtitle, onBack, children }:
  { title: string; subtitle?: ReactNode; onBack?: (() => void) | undefined; children?: ReactNode }) {
  return (
    <header className={styles.header}>
      {onBack && <IconButton icon="back" label="Back" isFilled onClick={onBack} />}
      <div className={styles.headerText}>
        <h1>{title}</h1>
        {subtitle && <div className={styles.subtitle}>{subtitle}</div>}
      </div>
      {children}
    </header>
  );
}

export function SectionTitle({ title, note }: { title: string; note?: ReactNode }) {
  return <div className={styles.sectionTitle}><h2>{title}</h2><span>{note}</span></div>;
}

export function Card({ isBrand = false, children }: { isBrand?: boolean; children: ReactNode }) {
  return <section className={classes(styles.card, isBrand && styles.brandCard)}>{children}</section>;
}

export function Row({ icon, title, detail, end, onClick }:
  { icon?: IconName; title: ReactNode; detail?: ReactNode; end?: ReactNode; onClick?: () => void }) {
  const content = (
    <>
      {icon && <span className={styles.rowIcon}><Icon name={icon} /></span>}
      <span className={styles.rowText}>
        <span className={styles.rowTitle}>{title}</span>
        {detail && <span className={styles.rowDetail}>{detail}</span>}
      </span>
      {end ?? (onClick && <Icon name="next" size={18} weight={2.5} />)}
    </>
  );
  return onClick
    ? <button type="button" className={styles.row} onClick={onClick}>{content}</button>
    : <div className={styles.row}>{content}</div>;
}

export function Field({ label, hint, problem, ...input }:
  { label: string; hint?: ReactNode; problem?: string | undefined } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>{label}</label>
      <input
        id={id} type="text" autoComplete="off" autoCorrect="off" spellCheck={false} {...input} className={styles.input}
        aria-invalid={problem !== undefined} aria-describedby={`${id}-note`}
      />
      <span id={`${id}-note`}>
        {problem ? <span className={styles.problem}>{problem}</span> : hint && <span className={styles.hint}>{hint}</span>}
      </span>
    </div>
  );
}

export function Message({ tone, children }: { tone: 'problem' | 'good' | 'warning'; children: ReactNode }) {
  return <div className={styles.message} data-tone={tone} role={tone === 'problem' ? 'alert' : 'status'}>{children}</div>;
}

/** A question that must be answered before anything else. */
export function Dialog({ label, children }: { label: string; children: ReactNode }) {
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    const before = document.activeElement;
    box.current?.focus();
    return () => {
      if (before instanceof HTMLElement) before.focus();
    };
  }, []);
  return (
    <div className={styles.backdrop}>
      <section ref={box} tabIndex={-1} role="alertdialog" aria-modal="true" aria-label={label} className={styles.dialog}>{children}</section>
    </div>
  );
}

export const Stack = ({ children }: { children: ReactNode }) => <div className={styles.stack}>{children}</div>;
export const Actions = ({ children }: { children: ReactNode }) => <div className={styles.actions}>{children}</div>;
export const Note = ({ children }: { children: ReactNode }) => <p className={styles.note}>{children}</p>;

/** Green for up, red for down. The sign in the text says the same, for anyone who can't tell them apart. */
export function Move({ direction, children }: { direction: 'up' | 'down' | 'flat'; children: ReactNode }) {
  return <span className={styles[direction]}>{children}</span>;
}
