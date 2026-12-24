// Дневник на админската помощ: кой, какво и кога. Без стойности — старият имейл
// или текстът на профила са лични данни и нямат място тук.

import { index, pgEnum, pgTable, uuid } from 'drizzle-orm/pg-core';

import { users } from '../auth/user.schema';
import { createdAt, primaryId } from '../core/db/columns';
import { organizations } from './organization.schema';

export const adminActionEnum = pgEnum('admin_action', [
  'profile_updated',
  'profile_image_changed',
  'password_link_issued',
  'login_email_changed',
]);

export const adminActions = pgTable(
  'admin_actions',
  {
    id: primaryId(),
    // Следата надживява админа; изтритият се показва без име.
    adminId: uuid('admin_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    action: adminActionEnum('action').notNull(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
    orgId: uuid('org_id').references(() => organizations.id, {
      onDelete: 'cascade',
    }),
    // Без FK: клиентът може да изтрие профила, следата остава.
    profileId: uuid('profile_id'),
    createdAt: createdAt(),
  },
  (table) => [
    index('admin_actions_user_idx').on(table.userId),
    index('admin_actions_org_idx').on(table.orgId),
  ],
);

export type AdminAction = typeof adminActions.$inferSelect;
export type NewAdminAction = typeof adminActions.$inferInsert;
