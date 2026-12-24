import { desc, eq, inArray, or } from 'drizzle-orm';

import type { DbExecutor } from '@/modules/core';

import { users } from '../auth/user.schema';
import {
  type AdminAction,
  adminActions,
  type NewAdminAction,
} from './admin-action.schema';

export type AdminActionInput = Pick<NewAdminAction, 'action'> & {
  readonly adminId: string;
  readonly userId?: string;
  readonly orgId?: string;
  readonly profileId?: string;
};

export async function recordAdminAction(
  executor: DbExecutor,
  input: AdminActionInput,
): Promise<void> {
  await executor.insert(adminActions).values(input);
}

export interface AdminActionRow {
  readonly id: string;
  readonly action: AdminAction['action'];
  readonly adminName: string | null;
  readonly createdAt: Date;
}

export interface ListAdminActionsInput {
  readonly userId: string;
  readonly orgIds: readonly string[];
  readonly limit: number;
}

/** Действията по акаунта и по организациите му, най-новите първи. */
export function listAdminActions(
  executor: DbExecutor,
  input: ListAdminActionsInput,
): Promise<AdminActionRow[]> {
  return executor
    .select({
      id: adminActions.id,
      action: adminActions.action,
      adminName: users.name,
      createdAt: adminActions.createdAt,
    })
    .from(adminActions)
    .leftJoin(users, eq(users.id, adminActions.adminId))
    .where(
      or(
        eq(adminActions.userId, input.userId),
        inArray(adminActions.orgId, [...input.orgIds]),
      ),
    )
    .orderBy(desc(adminActions.createdAt), desc(adminActions.id))
    .limit(input.limit);
}
