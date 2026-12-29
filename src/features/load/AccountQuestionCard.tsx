import type { AccountQuestion } from '../../services';
import { Actions, Button } from '../../ui';
import styles from './load.module.css';

/** Stops someone else's statements, or another account's, from being mixed into this portfolio. */
export function AccountQuestionCard({ question, onAnswer }: { question: AccountQuestion; onAnswer(isYes: boolean): void }) {
  const { account, statements, isAnother } = question;
  return (
    <section className={styles.question} role="alert">
      <p><strong>{isAnother ? 'This is a different account from the one you’ve loaded before.' : 'Is this the account in this portfolio?'}</strong></p>
      <dl><dt>{statements === 1 ? 'Statement' : `${statements} statements`}</dt><dd>{account}</dd></dl>
      <p>{isAnother ? 'Its trades and cash would be mixed in with what’s here. Load it only if this portfolio holds both.' : 'The app remembers a yes, and asks again only for a different account.'}</p>
      <Actions>
        <Button onClick={() => onAnswer(true)} look={isAnother ? 'plain' : 'primary'}>{isAnother ? 'Yes, load both' : 'Yes, load it'}</Button>
        <Button look={isAnother ? 'primary' : 'plain'} onClick={() => onAnswer(false)}>No, leave it out</Button>
      </Actions>
    </section>
  );
}
