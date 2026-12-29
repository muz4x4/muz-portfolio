import { useState, type FormEvent } from 'react';
import { deleteAsset, deleteValuation, saveValuation, valuationEntryOf, valuationsOf, type Asset, type Valuation } from '../../domain';
import { Actions, Button, Field, Note, Row, ScreenHeader, Stack } from '../../ui';
import { usePortfolio, useToday, useWorkspace } from '../hooks';
import { goBack, goInstead } from '../router';
import { ValuationForm } from './ValuationForm';

const UNDO_NOTE = 'You can bring it back in Settings, Changes, until you close the app.';

export function AddAssetScreen() {
  const { portfolio: store } = useWorkspace();
  const today = useToday();
  return (
    <>
      <ScreenHeader title="Add an asset" onBack={goBack} />
      <ValuationForm
        asksName entry={{ value: '', date: today, comment: '' }} others={[]} submitText="Add asset"
        onSubmit={async (values, name) => {
          const asset: Asset = { id: crypto.randomUUID(), name, enteredAt: Date.now() };
          const problem = await store.saveAsset(asset, { ...values, id: crypto.randomUUID(), assetId: asset.id, enteredAt: asset.enteredAt });
          if (!problem) goInstead({ screen: 'asset', id: asset.id });
          return problem;
        }}
      />
      <Note>It counts in your total assets from that date. It never counts in your portfolio or your profit. If there’s a loan on it, enter what it’s worth after the loan.</Note>
    </>
  );
}

export function AddValuationScreen({ asset }: { asset: Asset }) {
  const { portfolio: store } = useWorkspace();
  const portfolio = usePortfolio();
  const today = useToday();
  return (
    <>
      <ScreenHeader title="Add valuation" subtitle={asset.name} onBack={goBack} />
      <ValuationForm
        entry={{ value: '', date: today, comment: '' }} others={valuationsOf(portfolio, asset.id)} submitText="Add valuation"
        onSubmit={(values) => finish(store.edit((data) => saveValuation(data, { ...values, id: crypto.randomUUID(), assetId: asset.id, enteredAt: Date.now() })))}
      />
      <Note>An older date is fine. It goes into the history where it belongs.</Note>
    </>
  );
}

export function EditValuationScreen({ asset, valuation }: { asset: Asset; valuation: Valuation }) {
  const { portfolio: store } = useWorkspace();
  const portfolio = usePortfolio();
  return (
    <>
      <ScreenHeader title="Edit valuation" subtitle={asset.name} onBack={goBack} />
      <ValuationForm
        entry={valuationEntryOf(valuation)} others={valuationsOf(portfolio, asset.id).filter(({ id }) => id !== valuation.id)} submitText="Save changes"
        onSubmit={(values) => finish(store.edit((data) => saveValuation(data, { ...valuation, ...values })))}
      />
      <DeleteButton question="Delete this valuation?" detail={UNDO_NOTE} onDelete={() => void finish(store.edit((data) => deleteValuation(data, valuation.id)))} />
    </>
  );
}

export function EditAssetScreen({ asset }: { asset: Asset }) {
  const { portfolio: store } = useWorkspace();
  const [name, setName] = useState(asset.name);
  const [problem, setProblem] = useState<string>();

  async function rename(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (name.trim() === '') return setProblem('Give it a name, such as Car.');
    setProblem(await finish(store.saveAsset({ ...asset, name: name.trim() })) ?? undefined);
  }

  return (
    <>
      <ScreenHeader title="Rename or delete" subtitle={asset.name} onBack={goBack} />
      <form onSubmit={(event) => void rename(event)} noValidate>
        <Stack><Field label="Name" value={name} maxLength={40} autoCapitalize="words" problem={problem} hint="Its valuations stay as they are." onChange={(event) => { setName(event.target.value); setProblem(undefined); }} /></Stack>
        <Actions><Button type="submit">Save name</Button></Actions>
      </form>
      <DeleteButton
        question={`Delete ${asset.name}?`} detail={UNDO_NOTE}
        onDelete={() => void store.edit((data) => deleteAsset(data, asset.id)).then((failed) => { if (!failed) goInstead({ screen: 'home' }); })}
      />
      <Note>Deleting takes it out of your totals and graphs, the past included. If you’ve sold it and want to keep the past, add a valuation of 0 instead.</Note>
    </>
  );
}

/** Goes back once a change is saved. Otherwise the app already shows why it wasn't. */
async function finish(change: Promise<string | null>): Promise<string | null> {
  const problem = await change;
  if (!problem) goBack();
  return problem;
}

function DeleteButton({ question, detail, onDelete }: { question: string; detail: string; onDelete(): void }) {
  const [isAsking, setIsAsking] = useState(false);
  return (
    <Actions>
      {isAsking
        ? <Row title={question} detail={detail} end={<Button look="danger" style={{ width: 'auto' }} onClick={onDelete}>Delete</Button>} />
        : <Button look="danger" onClick={() => setIsAsking(true)}>Delete</Button>}
    </Actions>
  );
}
