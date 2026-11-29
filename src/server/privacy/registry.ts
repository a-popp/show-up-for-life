import type { Database } from '@/server/db/client';

/**
 * Data-owner registry: each module that stores user-owned data registers
 * how to export and erase it. Later phases plug in here instead of
 * retrofitting export/deletion across the schema.
 */
export interface DataOwnerRegistration {
  name: string;
  exportData: (db: Database, userId: string) => Promise<unknown>;
  /**
   * Erase or anonymize the owner's data for the user. Runs inside the
   * deletion transaction before the user row itself is removed; owners
   * whose rows cascade from the user row may omit this.
   */
  eraseData?: (db: Database, userId: string) => Promise<void>;
}

const owners: DataOwnerRegistration[] = [];

export function registerDataOwner(owner: DataOwnerRegistration): void {
  if (owners.some((existing) => existing.name === owner.name)) {
    throw new Error(`Duplicate data-owner registration: ${owner.name}`);
  }
  owners.push(owner);
}

export function listDataOwners(): readonly DataOwnerRegistration[] {
  return owners;
}

export function resetDataOwners(): void {
  owners.length = 0;
}
