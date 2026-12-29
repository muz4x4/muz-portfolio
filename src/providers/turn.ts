/** Whether someone is looking at an empty graph of one thing (`now`) or of many (`next`), or nobody is waiting yet (`last`). */
export type Urgency = 'now' | 'next' | 'last';

/** A request's place in the queue. It can still change while the request waits. */
export interface Turn {
  urgency: Urgency;
  onRaised?: () => void;
}
