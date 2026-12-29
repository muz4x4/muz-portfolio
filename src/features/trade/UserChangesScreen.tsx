import { useState } from 'react';
import { listUserChanges, type Portfolio } from '../../domain';
import type { Step } from '../../services';
import { Button, formatDateTime, Message, Note, Row, ScreenHeader, SectionTitle, Stack } from '../../ui';
import { describeStep } from '../describeStep';
import { useApp, usePortfolio, useStore, useWorkspace } from '../hooks';
import { goBack } from '../router';
import { UserChangeCard } from './UserChangeCard';

/** What the user has done, and the way back from each: every change since the app opened, and every broker's trade that isn't as the broker gave it. */
export function UserChangesScreen() {
  const { portfolio: store } = useWorkspace();
  const current = usePortfolio();
  const changes = listUserChanges(current);
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <>
      <ScreenHeader title="Changes" onBack={goBack} />
      {problem && <div style={{ padding: '0 12px 12px' }}><Message tone="problem">{problem}</Message></div>}
      <RecentChanges current={current} onProblem={setProblem} />
      <SectionTitle title="Broker’s trades you changed" />
      <Note>
        {changes.length === 0
          ? 'None. Every trade from your broker’s files is just as the broker gave it.'
          : 'These stay listed after you close the app. Putting one back changes only that trade.'}
      </Note>
      <Stack>
        {changes.map((change) => <UserChangeCard key={change.broker.id} change={change} isNamed onPutBack={() => void store.putBack(change.broker.id).then(setProblem)} />)}
      </Stack>
      <Note>Trades you changed before version 0.10.0 aren’t listed, because the app didn’t keep the broker’s figures then. To find them, load the broker’s file again.</Note>
    </>
  );
}

function RecentChanges({ current, onProblem }: { current: Portfolio; onProblem(problem: string | null): void }) {
  const { portfolio: store } = useWorkspace();
  const { past, undone } = useStore(store.steps);
  const isHidden = useStore(useApp().areAmountsHidden);
  /** What the data was on the near side of a step. */
  const nearSide = (steps: Step[], index: number) => steps[index + 1]?.portfolio ?? current;

  return (
    <>
      <SectionTitle title="Recent changes" note={past.length + undone.length === 0 ? '' : 'Newest first'} />
      <Note>
        {past.length + undone.length === 0
          ? 'None since you opened the app. Each change you make shows here, so you can go back to before it.'
          : 'Going back takes away that change and every one after it. They stay here, so you can bring them back until you close the app or another device’s changes arrive.'}
      </Note>
      {undone.map((step, index) => (
        <Row
          key={`undone ${undone.length - index}`} title={<s style={{ color: 'var(--muted)' }}>{describeStep(nearSide(undone, index), step.portfolio, isHidden)}</s>} detail={`${formatDateTime(step.at)}, undone`}
          end={<Button look="link" style={{ width: 'auto' }} onClick={() => void store.redo(undone.length - index).then(onProblem)}>Bring back</Button>}
        />
      ))}
      {past.map((step, index) => (
        <Row
          key={`past ${index}`} title={describeStep(step.portfolio, nearSide(past, index), isHidden)} detail={formatDateTime(step.at)}
          end={<Button look="link" style={{ width: 'auto' }} onClick={() => void store.undo(past.length - index).then(onProblem)}>Go back</Button>}
        />
      )).reverse()}
    </>
  );
}
