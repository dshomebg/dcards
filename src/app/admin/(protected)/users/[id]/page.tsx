import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';

import { type Column, DataTable } from '@/components/list';
import { Badge } from '@/components/ui/badge';
import { findUserById } from '@/modules/auth';
import { db } from '@/modules/core';
import {
  type AdminActionRow,
  findProfilesByOrg,
  listAdminActions,
  listMembershipsForUsers,
  type UserMembershipRow,
} from '@/modules/platform';

import { requireAdmin } from '../../current';
import { LoginEmailHelp, PasswordHelp } from './account-support';

export const metadata: Metadata = { title: 'Клиент' };

type Props = Readonly<{ params: Promise<{ id: string }> }>;

const LOG_LIMIT = 20;

const dateFormat = new Intl.DateTimeFormat('bg-BG', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

const ACTION_LABELS: Readonly<Record<AdminActionRow['action'], string>> = {
  profile_updated: 'Редактиран профил',
  profile_image_changed: 'Сменена снимка или лого',
  password_link_issued: 'Създаден линк за нова парола',
  login_email_changed: 'Сменен имейл за вход',
};

const LOG_COLUMNS: readonly Column<AdminActionRow>[] = [
  {
    key: 'when',
    header: 'Кога',
    className: 'whitespace-nowrap',
    cell: (row) => dateFormat.format(row.createdAt),
  },
  { key: 'what', header: 'Какво', cell: (row) => ACTION_LABELS[row.action] },
  { key: 'who', header: 'Кой', cell: (row) => row.adminName ?? '—' },
];

interface ProfileRow {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly org: UserMembershipRow;
}

const PROFILE_COLUMNS: readonly Column<ProfileRow>[] = [
  { key: 'name', header: 'Профил', cell: (row) => row.name },
  {
    key: 'slug',
    header: 'Адрес',
    className: 'font-mono',
    cell: (row) => (
      <Link href={`/${row.slug}`} className="underline">
        /{row.slug}
      </Link>
    ),
  },
  {
    key: 'org',
    header: 'Организация',
    cell: (row) => (
      <Link href={`/admin/orgs/${row.org.orgId}`} className="underline">
        {row.org.orgName}
      </Link>
    ),
  },
  {
    key: 'edit',
    header: 'Действия',
    cell: (row) => (
      <Link
        href={`/admin/orgs/${row.org.orgId}/profiles/${row.id}`}
        className="underline"
      >
        Редактирай
      </Link>
    ),
  },
];

async function loadProfiles(
  orgs: readonly UserMembershipRow[],
): Promise<ProfileRow[]> {
  const lists = await Promise.all(
    orgs.map(async (org) =>
      (await findProfilesByOrg(db, org.orgId)).map((profile) => ({
        id: profile.id,
        name: `${profile.firstName} ${profile.lastName}`,
        slug: profile.slug,
        org,
      })),
    ),
  );
  return lists.flat();
}

function Section({
  title,
  children,
}: Readonly<{ title: string; children: React.ReactNode }>) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

// Сесията първо (без нея е login, не 404); после не-UUID → 404 без заявка.
export default async function UserPage(props: Props) {
  await requireAdmin();
  const { id } = await props.params;
  if (!z.uuid().safeParse(id).success) notFound();

  const user = await findUserById(db, id);
  if (user === null) notFound();
  const orgs = await listMembershipsForUsers(db, [id]);
  const [profiles, log] = await Promise.all([
    loadProfiles(orgs),
    listAdminActions(db, {
      userId: id,
      orgIds: orgs.map((org) => org.orgId),
      limit: LOG_LIMIT,
    }),
  ]);

  return (
    <main className="flex flex-col gap-8 px-6 py-10">
      <div>
        <Link href="/admin/users" className="text-text-muted text-sm underline">
          Потребители
        </Link>
        <h1 className="mt-1 text-2xl font-semibold">{user.name}</h1>
        <p className="text-text-muted mt-1 flex flex-wrap items-center gap-2 text-sm">
          {user.email}
          {user.emailVerifiedAt === null ? (
            <Badge tone="warning">непотвърден</Badge>
          ) : (
            <Badge tone="success">потвърден</Badge>
          )}
          създаден {dateFormat.format(user.createdAt)}
        </p>
      </div>

      <Section title="Профили">
        {profiles.length === 0 ? (
          <p className="text-text-muted text-sm">
            Още няма профили — клиентът създава първия от акаунта си.
          </p>
        ) : (
          <DataTable
            caption="Профили"
            columns={PROFILE_COLUMNS}
            rows={profiles}
            rowKey={(row) => row.id}
          />
        )}
      </Section>

      {user.isAdmin ? (
        <p className="text-text-muted text-sm">
          Това е акаунт на админ — паролата му се сменя от „Настройки" в /app.
        </p>
      ) : (
        <>
          <Section title="Забравена парола">
            <PasswordHelp
              key={user.email}
              userId={user.id}
              email={user.email}
            />
          </Section>
          <Section title="Имейл за вход">
            <LoginEmailHelp userId={user.id} email={user.email} />
          </Section>
        </>
      )}

      <Section title="Какво сме променяли">
        {log.length === 0 ? (
          <p className="text-text-muted text-sm">Още нищо.</p>
        ) : (
          <DataTable
            caption="Какво сме променяли"
            columns={LOG_COLUMNS}
            rows={log}
            rowKey={(row) => row.id}
          />
        )}
      </Section>
    </main>
  );
}
