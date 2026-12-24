'use server';

// Редакторът на клиентски профил от админа. `orgId` е вързан от страницата, но
// пак се проверява: „чужд профил" го пази WHERE-ът на сервизите.

import { z } from 'zod';

import type {
  RemoveProfileImageResult,
  UploadProfileImageResult,
} from '@/app/app/(protected)/profiles/[id]/image-actions';
import {
  clearProfileImage,
  profileImageArgsSchema,
  readImageFile,
  storeProfileImage,
  writeProfile,
} from '@/app/app/(protected)/profiles/[id]/profile-write';
import { profileFormSchema } from '@/app/app/(protected)/profiles/[id]/schema';
import { logUnexpected } from '@/lib/log-unexpected';
import {
  db,
  type DbExecutor,
  ImageError,
  tooManyMessage,
} from '@/modules/core';
import {
  type AdminActionInput,
  type ProfileEditDto,
  ProfileError,
  recordAdminAction,
} from '@/modules/platform';

import { requireAdmin } from '../../../../current';
import {
  adminActionLimit,
  adminImageUploadLimit,
} from '../../../../rate-limit';

interface Failure {
  readonly ok: false;
  readonly message: string;
}

export type SaveClientProfileResult =
  { readonly ok: true; readonly profile: ProfileEditDto } | Failure;

const failure = (message: string): Failure => ({ ok: false, message });

const ID_INVALID = 'Профилът не съществува.';
const IMAGE_FAILED = 'Изображението не беше записано — опитай пак след малко.';

const idsSchema = z.object({ orgId: z.uuid(), profileId: z.uuid() });
const imageArgsSchema = profileImageArgsSchema.extend({ orgId: z.uuid() });

/** `redirect` без админ хвърля — вика се извън `try`. */
async function authorize(
  limit: (adminId: string) => Promise<number | null>,
): Promise<{ adminId: string } | Failure> {
  const admin = await requireAdmin();
  const retryAfter = await limit(admin.id);
  if (retryAfter !== null) return failure(tooManyMessage(retryAfter));
  return { adminId: admin.id };
}

function imageFailure(where: string, error: unknown): Failure {
  if (error instanceof ImageError || error instanceof ProfileError) {
    return failure(error.message);
  }
  logUnexpected(where, error);
  return failure(IMAGE_FAILED);
}

const record =
  (input: AdminActionInput) =>
  (tx: DbExecutor): Promise<void> =>
    recordAdminAction(tx, input);

export async function saveClientProfileAction(
  orgId: unknown,
  profileId: unknown,
  input: unknown,
): Promise<SaveClientProfileResult> {
  const ids = idsSchema.safeParse({ orgId, profileId });
  if (!ids.success) return failure(ID_INVALID);
  const parsed = profileFormSchema.safeParse(input);
  if (!parsed.success) {
    return failure(parsed.error.issues[0]?.message ?? 'Невалидни данни.');
  }

  const auth = await authorize(adminActionLimit);
  if ('ok' in auth) return auth;

  try {
    const { data } = ids;
    const profile = await db.transaction(async (tx) => {
      const saved = await writeProfile(
        tx,
        data.orgId,
        data.profileId,
        parsed.data,
      );
      await recordAdminAction(tx, {
        action: 'profile_updated',
        adminId: auth.adminId,
        ...data,
      });
      return saved;
    });
    return { ok: true, profile };
  } catch (error) {
    if (error instanceof ProfileError) return failure(error.message);
    logUnexpected('saveClientProfileAction', error);
    return failure('Профилът не беше записан — опитай пак след малко.');
  }
}

export async function uploadClientProfileImageAction(
  orgId: unknown,
  profileId: unknown,
  kind: unknown,
  formData: FormData,
): Promise<UploadProfileImageResult> {
  const args = imageArgsSchema.safeParse({ orgId, profileId, kind });
  if (!args.success) return failure(ID_INVALID);
  const read = readImageFile(formData);
  if ('message' in read) return failure(read.message);

  const auth = await authorize(adminImageUploadLimit);
  if ('ok' in auth) return auth;

  try {
    const { data } = args;
    const key = await storeProfileImage(
      data,
      read.file,
      record({
        action: 'profile_image_changed',
        adminId: auth.adminId,
        orgId: data.orgId,
        profileId: data.profileId,
      }),
    );
    return { ok: true, key };
  } catch (error) {
    return imageFailure('uploadClientProfileImageAction', error);
  }
}

export async function removeClientProfileImageAction(
  orgId: unknown,
  profileId: unknown,
  kind: unknown,
): Promise<RemoveProfileImageResult> {
  const args = imageArgsSchema.safeParse({ orgId, profileId, kind });
  if (!args.success) return failure(ID_INVALID);

  const auth = await authorize(adminActionLimit);
  if ('ok' in auth) return auth;

  try {
    const { data } = args;
    await clearProfileImage(
      data,
      record({
        action: 'profile_image_changed',
        adminId: auth.adminId,
        orgId: data.orgId,
        profileId: data.profileId,
      }),
    );
    return { ok: true };
  } catch (error) {
    return imageFailure('removeClientProfileImageAction', error);
  }
}
