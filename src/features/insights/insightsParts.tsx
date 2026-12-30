import type { CSSProperties, ReactNode } from 'react';
import type { InsightLink, InsightMover, InsightStory } from '../../domain';
import { Amounts, formatMove, formatPercent, Icon, Move, moveColour } from '../../ui';
import styles from './insights.module.css';
import { siteOf } from './insightsText';

export const WATCHING = 'Watching';

/** Each row is laid out by itself, so all are told how long the longest figure is. Then the column before it lines up too. */
export const lastColumn = (texts: readonly string[]) => ({ '--longest': Math.max(...texts.map((text) => text.length)) }) as CSSProperties;

export function Moved({ move: { percent, change }, isHidden }: { move: Pick<InsightMover, 'percent' | 'change'>; isHidden: boolean }) {
  if (change === null) return <span className={styles.pair}><Move direction={moveColour(percent)}>{formatPercent(percent)}</Move><span className={styles.quiet}>{WATCHING}</span></span>;
  return <Move direction={moveColour(change)}><span className={styles.pair}><span>{formatPercent(percent)}</span><span>{formatMove(change, { isHidden })}</span></span></Move>;
}

export function StoryList({ stories, isOpen }: { stories: readonly InsightStory[]; isOpen?: boolean | undefined }) {
  return (
    <>
      {stories.map(({ title: name, when, more, link }, index) => (
        <More key={index} title={when ? <><strong>{when}:</strong> {name}</> : name} isPlain isOpen={isOpen}>
          <p><Amounts>{more}</Amounts></p>
          <StoryLink link={link} />
        </More>
      ))}
    </>
  );
}

/** One line that opens for more. They start closed, except where one stock’s are all there is to read. */
export function More({ title, detail, end, isPlain, isOpen, children }: { title: ReactNode; detail?: string; end?: ReactNode; /** A sentence, not a name. */ isPlain?: boolean; isOpen?: boolean | undefined; children: ReactNode }) {
  return (
    <details className={styles.more} open={isOpen}>
      <summary>
        <Icon name="next" size={16} weight={2.6} />
        <span className={styles.line}>
          <span className={styles.name} data-plain={isPlain}><span><Amounts>{title}</Amounts></span>{end}</span>
          {detail && <span className={styles.quiet}><Amounts>{detail}</Amounts></span>}
        </span>
      </summary>
      <div className={styles.rest}>{children}</div>
    </details>
  );
}

export function StoryLink({ link }: { link: InsightLink | null }) {
  if (!link) return null;
  const site = siteOf(link.url);
  return <p><a href={link.url} target="_blank" rel="noopener noreferrer">{link.title}{site !== link.title && <small> ({site})</small>}</a></p>;
}
