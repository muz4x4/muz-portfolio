import { useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { Icon } from './Icon';
import { landingIndex, limitOffset, shiftOf, type Reorder } from './reorder';
import styles from './ReorderableList.module.css';

interface Drag extends Reorder {
  id: string;
  /** The order when the drag began. Once the list has another, the drag is over. */
  order: string;
  /** Measured from the top of the list, so scrolling during a drag does no harm. */
  grabbedAt: number;
  offset: number;
  /** Let go, and waiting for the new order to be saved. */
  isDropped: boolean;
}

interface ReorderableListProps {
  items: readonly { id: string; name: string }[];
  /** Called once, when a row lands somewhere new. Gives back a problem, or null if it was saved. */
  onMove(id: string, steps: number): Promise<string | null>;
  /** Draws one row, with the handle wherever it suits. */
  children(id: string, handle: ReactNode): ReactNode;
}

/** A list put in order by dragging each row's handle, or with the arrow keys while a handle has focus. */
export function ReorderableList({ items, onMove, children }: ReorderableListProps) {
  const list = useRef<HTMLUListElement>(null);
  const [latest, setDrag] = useState<Drag | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const hintId = useId();
  const order = items.map(({ id }) => id).join(' ');
  const drag = latest?.order === order ? latest : null;
  const landing = drag && landingIndex(drag, drag.offset);

  const distanceDownList = (event: PointerEvent) => event.clientY - (list.current?.getBoundingClientRect().top ?? 0);
  const offsetNow = (held: Drag, event: PointerEvent) => limitOffset(held, distanceDownList(event) - held.grabbedAt);

  async function move(index: number, steps: number): Promise<void> {
    const item = items[index];
    const to = index + steps;
    if (!item || steps === 0 || to < 0 || to >= items.length) return;
    const problem = await onMove(item.id, steps);
    if (!problem) setAnnouncement(`${item.name} is now ${to + 1} of ${items.length}`);
  }

  function pickUp(event: PointerEvent<HTMLButtonElement>, id: string, from: number): void {
    if (!event.isPrimary || event.button !== 0 || !list.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const heights = Array.from(list.current.children, (row) => row.getBoundingClientRect().height);
    setDrag({ id, order, heights, from, grabbedAt: distanceDownList(event), offset: 0, isDropped: false });
  }

  function follow(event: PointerEvent): void {
    if (drag && !drag.isDropped) setDrag({ ...drag, offset: offsetNow(drag, event) });
  }

  function drop(event: PointerEvent): void {
    if (!drag || drag.isDropped) return;
    const to = landingIndex(drag, offsetNow(drag, event));
    // Rests in its new place while the order is saved, and goes back if that fails.
    const dropped = { ...drag, offset: shiftOf(drag, to, drag.from), isDropped: true };
    setDrag(dropped);
    void move(drag.from, to - drag.from).finally(() => setDrag((current) => (current === dropped ? null : current)));
  }

  function moveByKey(event: KeyboardEvent, index: number): void {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    if (!drag) void move(index, event.key === 'ArrowUp' ? -1 : 1);
  }

  return (
    <>
      <ul ref={list} className={styles.list} data-dragging={drag ? '' : undefined}>
        {items.map(({ id, name }, index) => {
          const isHeld = drag?.id === id;
          const shift = !drag || landing === null ? 0 : isHeld ? drag.offset : shiftOf(drag, landing, index);
          return (
            <li
              key={id} className={styles.item} data-state={isHeld ? (drag.isDropped ? 'dropped' : 'held') : undefined}
              style={shift === 0 ? undefined : { transform: `translateY(${shift}px)` }}
            >
              {children(id, (
                <button
                  type="button" className={styles.handle} aria-label={`Move ${name}`} aria-describedby={hintId} disabled={items.length < 2}
                  onPointerDown={(event) => pickUp(event, id, index)} onPointerMove={follow} onPointerUp={drop}
                  onPointerCancel={() => setDrag(null)} onKeyDown={(event) => moveByKey(event, index)}
                >
                  <Icon name="grip" />
                </button>
              ))}
            </li>
          );
        })}
      </ul>
      <span id={hintId} hidden>Drag, or use the up and down arrow keys.</span>
      <span className={styles.spoken} aria-live="polite">{announcement}</span>
    </>
  );
}
