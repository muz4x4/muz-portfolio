import { useState } from 'react';
import { parseAmount, setTypedPrice, type Instrument } from '../../domain';
import { Actions, Button, Field, Note, ScreenHeader, Stack } from '../../ui';
import { currencySymbol } from '../currencySymbol';
import { useWorkspace } from '../hooks';
import { goBack } from '../router';

/** For anything no price feed covers. */
export function TypedPriceScreen({ instrument }: { instrument: Instrument }) {
  const { portfolio } = useWorkspace();
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<string>();

  async function save(): Promise<void> {
    const price = parseAmount(text);
    if (!price) return setProblem('Enter the price of one unit.');
    if (!await portfolio.edit((current) => setTypedPrice(current, instrument.id, { price, enteredAt: Date.now() }))) goBack();
  }

  return (
    <>
      <ScreenHeader title={`Price of ${instrument.symbol}`} onBack={goBack} />
      <Stack>
        <Field label={`Price of one unit, ${currencySymbol(instrument.currency)}`} inputMode="decimal" value={text} problem={problem} onChange={(event) => setText(event.target.value)} />
      </Stack>
      <Actions><Button onClick={() => void save()}>Save price</Button></Actions>
      <Note>It shows with its age, so you know when to update it. A live price takes over if one becomes available.</Note>
    </>
  );
}
