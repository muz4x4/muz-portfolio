import { useState } from 'react';
import type { Instrument } from '../../domain';
import { Amounts, Move } from '../../ui';
import { showPrice } from '../showPrice';
import { changedDigits } from './changedDigits';

/** A live price to the cent. The digits its last change altered are green or red until the next one. */
export function ChangingPrice({ instrument, price }: { instrument: Instrument; price: number }) {
  const text = showPrice(instrument, price, { hasCents: true });
  const [shown, setShown] = useState({ price, text, same: text, changed: '', direction: 'flat' as 'up' | 'down' | 'flat' });
  // A move too small to see leaves the colours as they were.
  if (text !== shown.text) {
    const [same, changed] = changedDigits(shown.text, text);
    setShown({ price, text, same, changed, direction: price > shown.price ? 'up' : 'down' });
  }
  return <><Amounts>{shown.same}</Amounts>{shown.changed && <Move direction={shown.direction}>{shown.changed}</Move>}</>;
}
