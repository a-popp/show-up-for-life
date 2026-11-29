import type { ReactNode } from 'react';

export type PrivacyNoticeEntry = {
  /** Immutable version identifier recorded in consent records. */
  version: string;
  /** Short human-readable summary of what this version introduced. */
  summary: string;
  /** The full notice text. Rendered read-only; never edited after publication. */
  Content: () => ReactNode;
};
