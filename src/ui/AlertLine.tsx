import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Amounts } from './Amounts';
import styles from './AnalysisChart.module.css';
import { Icon } from './Icon';

const NUDGE = 0.005;

interface AlertLineProps {
  price: number;
  /** Where the price falls on the chart. It may be above or below what is shown. */
  y: number | null;
  height: number;
  /** Room to leave for the scale. */
  right: number;
  formatPrice(price: number): string;
  priceAt(y: number): number | null;
  onMove(price: number): void;
  onRemove(): void;
}

/**
 * A price alert: a line across the chart, with a handle to drag it by. The handle sits above the
 * chart and takes the finger for itself, so dragging it never moves the chart. An alert that is off
 * the scale waits at the edge, where it can still be dragged.
 */
export function AlertLine({ price, y, height, right, formatPrice, priceAt, onMove, onRemove }: AlertLineProps) {
  const [drag, setDrag] = useState<{ start: number; from: number; y: number } | null>(null);
  if (y === null || height === 0) return null;
  const isAbove = y < 0;
  const isOff = isAbove || y > height;
  const shownY = drag?.y ?? Math.min(Math.max(y, 0), height);
  const shownPrice = drag && drag.y !== drag.from ? (priceAt(drag.y) ?? price) : price;

  function begin(event: PointerEvent<HTMLElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({ start: event.clientY, from: shownY, y: shownY });
  }
  function follow(event: PointerEvent<HTMLElement>) {
    if (drag) setDrag({ ...drag, y: Math.min(Math.max(drag.from + event.clientY - drag.start, 0), height) });
  }
  function finish() {
    // A tap that didn't move is not a drag.
    if (drag && Math.abs(drag.y - drag.from) > 2 && shownPrice > 0) onMove(shownPrice);
    setDrag(null);
  }
  function nudge(event: KeyboardEvent) {
    const by = { ArrowUp: NUDGE, ArrowDown: -NUDGE }[event.key];
    if (by === undefined) return;
    event.preventDefault();
    onMove(price * (1 + by));
  }

  return (
    <div className={styles.alert} style={{ top: shownY, right }} data-dragging={drag !== null || undefined}>
      {/* The handle stays whole when its line is near the top or bottom. */}
      <div className={styles.alertHandle} style={{ top: Math.min(Math.max(shownY, 22), height - 22) - shownY }}>
        <button
          type="button" role="slider" aria-orientation="vertical" aria-label="Price alert" aria-valuenow={price} aria-valuetext={formatPrice(price)}
          className={styles.alertGrip} onPointerDown={begin} onPointerMove={follow} onPointerUp={finish} onPointerCancel={() => setDrag(null)} onKeyDown={nudge}
        >
          <Icon name={isOff && !drag ? (isAbove ? 'up' : 'down') : 'bell'} size={16} weight={2.5} />
          <span><Amounts>{formatPrice(shownPrice)}</Amounts></span>
        </button>
        <button type="button" className={styles.alertRemove} aria-label={`Remove the alert at ${formatPrice(price)}`} onClick={onRemove}><Icon name="close" size={16} weight={2.5} /></button>
      </div>
    </div>
  );
}
