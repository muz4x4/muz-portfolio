import { listAssets, moveAsset, valuationsOf } from '../../domain';
import { Actions, Button, formatMoney, Icon, IconButton, Note, ReorderableList, Row, ScreenHeader } from '../../ui';
import { useApp, usePortfolio, useStore, useWorkspace } from '../hooks';
import { go, goBack } from '../router';

/** Every asset, to add, rename, delete or put in order. */
export function AssetsScreen() {
  const { portfolio: store } = useWorkspace();
  const portfolio = usePortfolio();
  const isHidden = useStore(useApp().areAmountsHidden);
  const assets = listAssets(portfolio);
  return (
    <>
      <ScreenHeader title="Assets" subtitle="What you own besides your portfolio" onBack={goBack} />
      <ReorderableList items={assets} onMove={(id, steps) => store.edit((data) => moveAsset(data, id, steps))}>
        {(id, handle) => {
          const asset = assets.find((each) => each.id === id);
          const latest = valuationsOf(portfolio, id).at(-1);
          return asset && (
            <Row
              title={asset.name} detail={latest ? formatMoney(latest.value, { isHidden }) : 'No value yet'}
              end={
                <span style={{ display: 'flex', alignItems: 'center', marginRight: -8 }}>
                  <IconButton icon="next" label={`Rename or delete ${asset.name}`} onClick={() => go({ screen: 'edit-asset', id })} />
                  {handle}
                </span>
              }
            />
          );
        }}
      </ReorderableList>
      <Actions><Button onClick={() => go({ screen: 'add-asset' })}>Add an asset</Button></Actions>
      {assets.length > 1 && <Note>Drag <Icon name="grip" size={16} /> to change the order. Tap the arrow to rename or delete one.</Note>}
      <Note>Add anything you own, such as a home or a car, and update its value whenever you like.</Note>
    </>
  );
}
