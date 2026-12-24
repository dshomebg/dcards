// Превюто на редактора иска темите на публичната страница.
import '@/app/[slug]/profile-theme.css';

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';

import { editorPlan } from '@/app/app/(protected)/profiles/[id]/editor-plan';
import { ProfileEditor } from '@/app/app/(protected)/profiles/[id]/profile-editor';
import { db, env } from '@/modules/core';
import { getOrganizationForAdmin, getProfileForEdit } from '@/modules/platform';

import { requireAdmin } from '../../../../current';
import {
  removeClientProfileImageAction,
  saveClientProfileAction,
  uploadClientProfileImageAction,
} from './actions';

export const metadata: Metadata = { title: 'Профил на клиент' };

type Props = Readonly<{
  params: Promise<{ id: string; profileId: string }>;
}>;

const paramsSchema = z.object({ id: z.uuid(), profileId: z.uuid() });

// Сесията първо (без нея е login, не 404); профил от друга org → 404.
export default async function ClientProfilePage(props: Props) {
  await requireAdmin();
  const params = paramsSchema.safeParse(await props.params);
  if (!params.success) notFound();
  const { id: orgId, profileId } = params.data;

  const org = await getOrganizationForAdmin(db, orgId);
  if (org === null) notFound();
  const profile = await getProfileForEdit(db, orgId, profileId);
  if (profile === null) notFound();

  const { APP_NAME, APP_URL } = env();
  return (
    <ProfileEditor
      profile={profile}
      plan={editorPlan(org)}
      appName={APP_NAME}
      appUrl={APP_URL}
      actions={{
        save: saveClientProfileAction.bind(null, orgId),
        uploadImage: uploadClientProfileImageAction.bind(null, orgId),
        removeImage: removeClientProfileImageAction.bind(null, orgId),
      }}
      back={{ href: `/admin/orgs/${orgId}`, label: `Клиент: ${org.name}` }}
    />
  );
}
