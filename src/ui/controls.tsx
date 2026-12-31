import { createContext, useContext, useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type Ref } from 'react';
import { Amounts } from './Amounts';
import styles from './controls.module.css';
import { Icon, type IconName } from './Icon';

function classes(...names: (string | false | undefined)[]): string {
  return names.filter(Boolean).join(' ');
}

type ButtonLook = 'primary' | 'light' | 'plain' | 'raised' | 'link' | 'danger';

export function Button({ look = 'primary', children, ...rest }: { look?: ButtonLook } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...rest} className={classes(styles.button, styles[look])}><Amounts>{children}</Amounts></button>;
}

/** Opens another website, which learns nothing about where the user came from. */
export function LinkButton({ look = 'primary', href, onClick, children }: { look?: ButtonLook; href: string; onClick?(): void; children: ReactNode }) {
  return <a href={href} onClick={onClick} target="_blank" rel="noopener noreferrer" className={classes(styles.button, styles.linkButton, styles[look])}>{children}</a>;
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
          <Amounts>{option.text}</Amounts>
        </button>
      ))}
    </div>
  );
}

/** Goes at the end of every screen's header, such as the button for Settings. */
export const HeaderEnd = createContext<ReactNode>(null);

export function ScreenHeader({ title, subtitle, onBack, children }:
  { title: string; subtitle?: ReactNode; onBack?: (() => void) | undefined; children?: ReactNode }) {
  return (
    <header className={styles.header}>
      {onBack && <IconButton icon="back" label="Back" isFilled onClick={onBack} />}
      <div className={styles.headerText}>
        <h1><Amounts>{title}</Amounts></h1>
        {subtitle && <div className={styles.subtitle}><Amounts>{subtitle}</Amounts></div>}
      </div>
      {children}
      {useContext(HeaderEnd)}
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
        <span className={styles.rowTitle}><Amounts>{title}</Amounts></span>
        {detail && <span className={styles.rowDetail}><Amounts>{detail}</Amounts></span>}
      </span>
      {end ?? (onClick && <Icon name="next" size={18} weight={2.5} />)}
    </>
  );
  return onClick
    ? <button type="button" className={styles.row} onClick={onClick}>{content}</button>
    : <div className={styles.row}>{content}</div>;
}

export function Field({ label, hint, problem, isLarge = false, action, ...input }:
  { label: string; hint?: ReactNode; problem?: string | undefined; /** For a figure that must be easy to read. */ isLarge?: boolean; /** A `FieldAction` or `FieldClear`, shown at the end of the box. */ action?: ReactNode } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}><Amounts>{label}</Amounts></label>
      <div className={styles.inputRow}>
        <input
          id={id} type="text" autoComplete="off" autoCorrect="off" spellCheck={false} {...input} className={classes(styles.input, isLarge && styles.largeInput)}
          aria-invalid={problem !== undefined} aria-describedby={`${id}-note`}
        />
        {action}
      </div>
      <span id={`${id}-note`}>
        {problem ? <span className={styles.problem}>{problem}</span> : hint && <span className={styles.hint}><Amounts>{hint}</Amounts></span>}
      </span>
    </div>
  );
}

export function FieldAction({ label, onClick, children }: { label: string; onClick(): void; children: ReactNode }) {
  return <button type="button" aria-label={label} onClick={onClick} className={styles.fieldAction}>{children}</button>;
}

/** A cross inside the end of the box. An iPhone's own time picker has no way to empty one. */
export function FieldClear({ label, onClick }: { label: string; onClick(): void }) {
  return <button type="button" aria-label={label} onClick={onClick} className={styles.fieldClear}><Icon name="close" size={18} /></button>;
}

/** A promise the user must tick before going on. The whole box can be tapped. */
export function TickBox({ isTicked, onChange, ref, children }:
  { isTicked: boolean; onChange(isTicked: boolean): void; ref?: Ref<HTMLInputElement>; children: ReactNode }) {
  return (
    <label className={styles.tickBox}>
      <input ref={ref} type="checkbox" checked={isTicked} onChange={(event) => onChange(event.target.checked)} />
      <span>{children}</span>
    </label>
  );
}

export function Message({ tone, children }: { tone: 'problem' | 'good' | 'warning' | 'plain'; children: ReactNode }) {
  return <div className={styles.message} data-tone={tone} role={tone === 'problem' ? 'alert' : 'status'}><Amounts>{children}</Amounts></div>;
}

/** A question that must be answered before anything else. `mayClose` is for one that comes back, so the app may still update itself under it. */
export function Dialog({ label, mayClose = false, children }: { label: string; mayClose?: boolean; children: ReactNode }) {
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
      <section ref={box} tabIndex={-1} role="alertdialog" data-may-close={mayClose || undefined} aria-modal="true" aria-label={label} className={styles.dialog}>{children}</section>
    </div>
  );
}

/** `fraction` runs from 0 to 1. */
export function ProgressBar({ label, fraction }: { label: string; fraction: number }) {
  const percent = Math.round(fraction * 100);
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className={styles.progress}>
      <div style={{ width: `${percent}%` }} />
    </div>
  );
}

export const Stack = ({ children }: { children: ReactNode }) => <div className={styles.stack}>{children}</div>;
/** Keeps the main button in view while a long screen scrolls behind it. Goes last in what it belongs to. */
export const MainAction = ({ children }: { children: ReactNode }) => <div className={styles.mainAction}>{children}</div>;
export const Actions = ({ children }: { children: ReactNode }) => <div className={styles.actions}>{children}</div>;
export const Note = ({ children }: { children: ReactNode }) => <p className={styles.note}><Amounts>{children}</Amounts></p>;

/** Green for up, red for down. The sign in the text says the same, for anyone who can't tell them apart. */
export function Move({ direction, children }: { direction: 'up' | 'down' | 'flat'; children: ReactNode }) {
  return <span className={styles[direction]}><Amounts>{children}</Amounts></span>;
}
