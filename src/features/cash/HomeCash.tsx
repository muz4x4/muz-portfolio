import { cashNow, checkCash } from '../../domain';
import { formatCash } from '../../ui';
import { useApp, usePortfolio, useStore, useToday } from '../hooks';
import { go } from '../router';
import { ByAge } from './ByAge';
import styles from './cash.module.css';
import { describeCashCheck } from './cashCheckText';

function useCashOnHome() {
  const portfolio = usePortfolio();
  const isHidden = useStore(useApp().areAmountsHidden);
  const today = useToday();
  const check = checkCash(portfolio, today);
  return { cash: cashNow(portfolio), check, text: check && describeCashCheck(check, today, isHidden), isHidden };
}

/** The balance on the portfolio card, to the cent. From files, its colour is their age, as on the Cash screen. */
export function HomeCashButton() {
  const { cash, check, isHidden } = useCashOnHome();
  const freshness = cash?.source === 'records' ? (check?.freshness ?? null) : null;
  return (
    <button type="button" className={styles.homeButton} onClick={() => go({ screen: 'cash' })}>
      Cash {cash ? <ByAge freshness={freshness}>{formatCash(cash.balance, { isHidden })}</ByAge> : <b>Set</b>}
    </button>
  );
}

/** What the button has no room for. A figure that doesn't add up is never hidden. */
export function HomeCashNote() {
  const { cash, text } = useCashOnHome();
  if (cash) return cash.source !== 'records' && text?.gap ? <>Cash is out by {text.gap} from {text.source}.</> : null;
  return text?.canUse && text.source === 'your files' ? <>Cash isn’t set. Your files say {text.workedOut}.</> : null;
}
