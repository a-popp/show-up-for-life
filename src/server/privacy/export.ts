import { getDatabase } from '@/server/db/client';
import { listDataOwners } from '@/server/privacy/registry';
import '@/server/privacy/registrations';

export const EXPORT_VERSION = 1;

export type UserDataExport = {
  exportVersion: number;
  exportedAt: string;
  userId: string;
  data: Record<string, unknown>;
};

export async function exportUserData(userId: string): Promise<UserDataExport> {
  const { db } = getDatabase();
  const data: Record<string, unknown> = {};

  for (const owner of listDataOwners()) {
    data[owner.name] = await owner.exportData(db, userId);
  }

  return {
    exportVersion: EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    userId,
    data,
  };
}
