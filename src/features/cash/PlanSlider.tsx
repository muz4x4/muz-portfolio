import { useState, type FormEvent } from 'react';
import { NOTHING_PLANNED, parseAmount, SLIDER_END, SMALLEST_TRADE, stepFrom, type PlanSide, type SliderChoice, type SliderLimits, type TradePlan } from '../../domain';
import { Button, Field, formatMoney, Icon, Segments } from '../../ui';
import styles from './cashAndShares.module.css';

interface Choosing {
  side: PlanSide;
  amount: number;
  limits: SliderLimits;
  isHidden: boolean;
  onChoose(choice: SliderChoice): void;
}

/** Three ways to choose an amount: drag for a rough one, tap an arrow to move by $500, or tap the amount to type it. */
export function PlanSlider({ position, plan, isSettling, onDrag, ...choosing }: Choosing & { position: number; plan: TradePlan; isSettling: boolean; onDrag(position: number): void }) {
  const { side, amount, limits, isHidden, onChoose } = choosing;
  const [isTyping, setIsTyping] = useState(false);
  if (isTyping) return <TypedAmount {...choosing} onDone={() => setIsTyping(false)} />;

  const title = amount === 0 ? 'Nothing to sell or buy' : side === 'sell' ? 'Raise from shares' : 'Spend on shares';
  const step = (direction: -1 | 1) => onChoose(stepFrom({ side, amount }, direction, limits));
  const isAt = (end: PlanSide) => amount > 0 && side === end && amount >= limits[end];
  return (
    <>
      <div className={styles.amount} data-side={amount === 0 ? undefined : side}>
        <span>{title}</span>
        <button type="button" aria-label={`Type the amount. Now ${formatMoney(amount, { isHidden })}`} onClick={() => setIsTyping(true)}><b>{formatMoney(amount, { isHidden })}</b></button>
        <small>{amount === 0 ? 'Tap the amount to type it' : describePlan(plan, amount, isSettling, isHidden)}</small>
      </div>
      <div className={styles.slider}>
        <button type="button" aria-label="Sell $500 more, or buy $500 less" disabled={isAt('sell')} onClick={() => step(-1)}><Icon name="back" size={20} weight={3} /></button>
        <input
          type="range" min={-SLIDER_END} max={SLIDER_END} step={1} value={position} aria-label="Sell or buy"
          aria-valuetext={amount === 0 ? 'Nothing' : `${side === 'sell' ? 'Sell' : 'Buy'} ${formatMoney(amount, { isHidden })}`}
          onChange={(event) => onDrag(Number(event.target.value))}
        />
        <button type="button" aria-label="Buy $500 more, or sell $500 less" disabled={isAt('buy')} onClick={() => step(1)}><Icon name="next" size={20} weight={3} /></button>
      </div>
      <div className={styles.ends}>
        <span>Sell all<br />{formatMoney(limits.sell, { isHidden })}</span>
        {amount > 0 && <button type="button" onClick={() => onChoose(NOTHING_PLANNED)}>Back to $0</button>}
        <span>Spend all cash<br />{formatMoney(limits.buy, { isHidden })}</span>
      </div>
    </>
  );
}

function describePlan({ trades, totalHome, leftOver }: TradePlan, amount: number, isSettling: boolean, isHidden: boolean): string {
  const done = `${trades.length} ${trades.length === 1 ? 'trade' : 'trades'}, ${formatMoney(totalHome, { isHidden })}`;
  if (leftOver < 0.5 || isHidden) return done;
  return `${done}. ${formatMoney(leftOver)} short${isSettling && leftOver > amount * 0.05 ? ' while some shares settle' : ', as shares are whole'}`;
}

const SIDES = [{ value: 'sell', text: 'Sell' }, { value: 'buy', text: 'Buy' }] as const;

/**
 * The only exact way. The sign is what happens to the cash (owner, 1 January 2027): plus sells shares and minus buys
 * them. It sets the switch, and is then taken out so that the two can't disagree. The switch is needed because an
 * iPhone's number keypad has no signs.
 */
function TypedAmount({ side: sideNow, amount, isHidden, onChoose, onDone }: Choosing & { onDone(): void }) {
  const [side, setSide] = useState<PlanSide>(amount === 0 ? 'sell' : sideNow);
  const [text, setText] = useState(amount === 0 || isHidden ? '' : String(Math.round(amount * 100) / 100));
  const [problem, setProblem] = useState<string>();

  function type(next: string): void {
    const [, sign, digits = ''] = /^\s*([-−–+]?)(.*)$/.exec(next) ?? [];
    if (sign) setSide(sign === '+' ? 'sell' : 'buy');
    setText(digits);
    setProblem(undefined);
  }

  function use(event: FormEvent): void {
    event.preventDefault();
    const typed = parseAmount(text);
    if (typed === null) return setProblem('Enter an amount, such as 10,000.');
    if (typed > 0 && typed < SMALLEST_TRADE) return setProblem(`Enter ${formatMoney(SMALLEST_TRADE)} or more. Smaller trades aren’t worth making.`);
    onChoose({ side, amount: typed });
    onDone();
  }

  return (
    <form noValidate className={styles.typed} onSubmit={use}>
      <Segments<PlanSide> label="Sell or buy shares" options={SIDES} value={side} onChange={setSide} />
      <Field
        label={side === 'sell' ? 'Raise from shares, $' : 'Spend on shares, $'} inputMode="decimal" isLarge autoFocus value={text} problem={problem}
        hint="Whole shares will come close to it." onFocus={(event) => event.target.select()} onChange={(event) => type(event.target.value)}
      />
      <div className={styles.buttons}>
        <Button type="submit">Use this amount</Button>
        <Button look="raised" onClick={onDone}>Cancel</Button>
      </div>
    </form>
  );
}
