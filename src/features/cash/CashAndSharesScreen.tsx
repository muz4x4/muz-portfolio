import { memo, useDeferredValue, useMemo, useState } from 'react';
import { amountAt, amountNow, planTrades, settlingMove, sliderPosition, type PlannedTrade, type PlanShare, type PlanSide, type SliderChoice, type TradePlan } from '../../domain';
import { Amounts, Card, formatCash, formatMoney, formatPrice, formatUnits, MASK, Note, Row, ScreenHeader, SectionTitle } from '../../ui';
import { useApp, useStore, useWorkspace } from '../hooks';
import { ShareTrend } from '../insights/ShareTrend';
import { goBack } from '../router';
import { showPrice } from '../showPrice';
import { CashAdviceCard } from './CashAdviceCard';
import styles from './cashAndShares.module.css';
import { PlanSlider } from './PlanSlider';
import { describePart, describeSettling, describeTrade, tagOf } from './planText';
import { usePlanning } from './usePlanning';

/** Turns an amount of cash into the shares to sell for it, or to buy with it. It only does the sums, and saves nothing but the user's rules and the amount. */
export function CashAndSharesScreen() {
  const { shares, leftOut, isPriceMissing, ranked, sharesValue, cash } = usePlanning();
  const isHidden = useStore(useApp().areAmountsHidden);
  const { plannedAmount } = useWorkspace();
  const chosen = useStore(plannedAmount);
  // The choice made here, until another device's takes its place. Once dragged, the slider stays under the finger and not at the round amount nearest to it.
  const [mine, setMine] = useState<{ choice: SliderChoice; at: number | null } | null>(null);
  const isMine = mine?.choice === chosen;
  const limits = { sell: sharesValue, buy: Math.max(0, cash ?? 0) };
  const { side } = chosen;
  const amount = amountNow(chosen, limits);
  const position = (isMine ? mine.at : null) ?? sliderPosition({ side, amount }, limits);
  const choose = (choice: SliderChoice) => { setMine({ choice, at: null }); plannedAmount.change(choice); };
  const drag = (at: number) => {
    const choice = amountAt(at, limits);
    setMine({ choice, at });
    plannedAmount.drag(choice);
  };
  const plan = useMemo(() => ({ side, ...planTrades(side, ranked[side], amount) }), [side, ranked, amount]);
  // The slider and its amount are drawn first. On a slow device the list may follow a moment later.
  const listed = useDeferredValue(plan);
  const settling = useMemo(() => shares.filter((share) => settlingMove(side, share) !== null), [shares, side]);

  return (
    <>
      <ScreenHeader title="Cash and shares" subtitle="Work out what to sell or buy" onBack={goBack} />
      <CashAdviceCard shares={shares} cash={cash} isPriceMissing={isPriceMissing} onShow={choose} />
      <div style={{ height: 10 }} />
      <Card>
        <PlanSlider position={position} side={side} amount={amount} plan={plan} isSettling={settling.length > 0} limits={limits} isHidden={isHidden} onDrag={drag} onChoose={choose} />
        {chosen.amount > 0 && <p className={styles.kept}>{explainKept(chosen, amount, isMine, isHidden)}</p>}
      </Card>
      {amount === 0
        ? <Note>{explainNothing(sharesValue, cash)}</Note>
        : <PlanList side={listed.side} plan={listed} isHidden={isHidden} />}
      {amount > 0 && settling.length > 0 && <Settling side={side} shares={settling} />}
      {leftOut.length > 0 && <Note>Left out, because they have no price now or don’t come in whole units: {leftOut.join(', ')}.</Note>}
      <Note>
        This places no trades and changes none of your records. Prices here update once a minute and leave out fees.
        It’s general information from fixed rules. It knows nothing of news or company results, and isn’t advice.
      </Note>
    </>
  );
}

/** The amount outlives the screen, so it says so. Otherwise an old one could pass for a new one. */
function explainKept(chosen: SliderChoice, amount: number, isMine: boolean, isHidden: boolean): string {
  if (!chosen.isAll && amount < chosen.amount) return `You chose ${formatMoney(chosen.amount, { isHidden })}, but there’s only ${formatMoney(amount, { isHidden })} ${chosen.side === 'sell' ? 'of shares to sell' : 'of cash to spend'} now.`;
  return isMine ? 'Kept for next time.' : 'Your amount from last time, with the shares worked out again now.';
}

function explainNothing(sharesValue: number, cash: number | null): string {
  if (sharesValue === 0) return 'You need shares with a price first.';
  if (cash === null) return 'Slide left to sell. To buy, set your cash first, on the Cash screen.';
  return 'Slide left to turn shares into cash, or right to turn cash into shares.';
}

const PlanList = memo(function PlanList({ side, plan: { trades, totalHome }, isHidden }: { side: PlanSide; plan: TradePlan; isHidden: boolean }) {
  return (
    <>
      <SectionTitle title={side === 'sell' ? 'Shares to sell' : 'Shares to buy'} note="Largest first" />
      {trades.length === 0 && <Note>No whole number of shares fits this amount. Slide further.</Note>}
      {trades.map((trade) => <PlanRow key={trade.share.instrument.id} side={side} trade={trade} isHidden={isHidden} />)}
      {trades.length > 0 && <div className={styles.sum}><span>Total</span><b>{formatCash(totalHome, { isHidden })}</b></div>}
      {trades.length > 0 && (
        <details className={styles.why}>
          <summary>Why these shares?</summary>
          <p>
            Each share’s even part is what it would get if all your shares were treated alike, by how much of each you hold. {side === 'sell' ? 'Overbought shares, and those in a long fall, sell up to twice that. Oversold ones, and those in a long rise, sell as little as half.' : 'Oversold shares, and those in a long rise, get up to twice that. Overbought ones, and those in a long fall, get as little as half.'}
          </p>
          <p>Up to $10,000 it uses three trades at most, then about one more for each extra $5,000. Within that, it takes no more than a quarter of a holding if it can. If not, it takes up to three quarters before adding a trade. It avoids trades under $500.</p>
          <p>RSI and Bollinger Bands are weak guides. On past prices of about 100 US companies, these choices leaned slightly the right way, because of the long trend. That’s a tie-breaker, not a forecast.</p>
        </details>
      )}
    </>
  );
});

/** Shares left out for now, by name, so that nothing is missing without a word. */
function Settling({ side, shares }: { side: PlanSide; shares: readonly PlanShare[] }) {
  return (
    <>
      <SectionTitle title="Settling" note={side === 'sell' ? 'Not sold for two trading days after a big drop' : 'Not bought for two trading days after a big rise'} />
      {shares.map((share) => {
        const move = settlingMove(side, share);
        return move && <Row key={share.instrument.id} title={share.instrument.symbol} detail={describeSettling(move)} />;
      })}
    </>
  );
}

function PlanRow({ side, trade, isHidden }: { side: PlanSide; trade: PlannedTrade; isHidden: boolean }) {
  const { share: { instrument, price, priceHome, units: held }, units, totalHome } = trade;
  const tag = tagOf(side, trade);
  const own = instrument.currency === 'AUD' ? null : showPrice(instrument, price);
  return (
    <section className={styles.trade}>
      <header>
        <b>{instrument.symbol}</b>
        <span>{instrument.name === instrument.symbol ? '' : instrument.name}</span>
        <b>{formatMoney(totalHome, { isHidden })}</b>
      </header>
      <div className={styles.sums}>
        <strong>{isHidden ? MASK : `${formatUnits(units)}${side === 'sell' ? ` of ${formatUnits(held)}` : ''}`} {units === 1 && side === 'buy' ? 'share' : 'shares'}</strong>
        <span><Amounts>{own ? `${own} = ` : ''}{formatPrice(priceHome)}</Amounts> each</span>
      </div>
      <div className={styles.part}>{describePart(side, trade, isHidden)}</div>
      {tag && <span className={styles.tag}>{tag}</span>}
      <p>{describeTrade(side, trade)}</p>
      <ShareTrend instrument={instrument} />
    </section>
  );
}
