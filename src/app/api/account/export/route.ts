import { writeAuditEvent } from '@/server/audit';
import { getSession } from '@/server/auth-session';
import { getDatabase } from '@/server/db/client';
import { exportUserData } from '@/server/privacy/export';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await getSession();
  if (!session) {
    return Response.json({ message: 'Not signed in.' }, { status: 401 });
  }

  const exported = await exportUserData(session.user.id);
  const { db } = getDatabase();
  await writeAuditEvent(db, {
    userId: session.user.id,
    eventType: 'account.exported',
  });

  return new Response(JSON.stringify(exported, null, 2), {
    status: 200,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'content-disposition': `attachment; filename="show-up-for-life-export-${exported.exportedAt.slice(0, 10)}.json"`,
    },
  });
}
