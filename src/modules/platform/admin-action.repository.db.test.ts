import { afterAll, describe, expect, it } from 'vitest';

import { db } from '@/modules/core';

import { users } from '../auth/user.schema';
import { listAdminActions, recordAdminAction } from './admin-action.repository';
import { createPersonalOrganization } from './organization.repository';

afterAll(async () => {
  await db.$client.end({ timeout: 5 });
});

async function insertUser(name: string): Promise<string> {
  const rows = await db
    .insert(users)
    .values({ email: `${name}@example.bg`, passwordHash: 'x', name })
    .returning({ id: users.id });
  return rows[0]?.id ?? '';
}

describe('admin actions', () => {
  it('lists the actions on the account and its organizations, newest first', async () => {
    const adminId = await insertUser('log-admin');
    const userId = await insertUser('log-client');
    const otherId = await insertUser('log-other');
    const org = await createPersonalOrganization(db, {
      ownerUserId: userId,
      name: 'C',
    });
    await recordAdminAction(db, {
      action: 'password_link_issued',
      adminId,
      userId,
    });
    await recordAdminAction(db, {
      action: 'profile_updated',
      adminId,
      orgId: org.id,
    });
    await recordAdminAction(db, {
      action: 'login_email_changed',
      adminId,
      userId: otherId,
    });

    const rows = await listAdminActions(db, {
      userId,
      orgIds: [org.id],
      limit: 10,
    });
    expect(rows.map((row) => row.action)).toEqual([
      'profile_updated',
      'password_link_issued',
    ]);
    expect(rows[0]?.adminName).toBe('log-admin');
    expect(
      await listAdminActions(db, { userId, orgIds: [], limit: 10 }),
    ).toHaveLength(1);
  });
});
