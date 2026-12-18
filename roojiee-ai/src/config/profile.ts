import type { Identify } from '../auth/session';
import type { LinkedBackend } from '../linker/BackendLinker';
import type { Row } from '../linker/types';
import type { Matrix } from '../rbac/permissions';

/** Everything that is specific to one business: its backends, its rules and what the assistant knows */
export interface Profile {
  name: string;
  assistant: string;
  /** Finishes the sentence "You are Roojiee AI, ..." */
  role: string;
  business: string;
  timeZone: string;
  facts: string[];
  synonyms?: Record<string, string[]>;
  guestTenant: string;
  matrix?: Matrix;
  backends: LinkedBackend[];
  identify: Identify;
  label?(entity: string, record: Row): string | undefined;
}
