import type { ReactNode } from 'react';

export type Topic = [title: string, text: ReactNode];

export interface HelpSection {
  title: string;
  /** Shown under the heading, before the topics. */
  lead?: ReactNode;
  topics: Topic[];
}
