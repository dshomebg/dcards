'use server';

// Снимката и логото се записват ВЕДНАГА при избор, не със „Запази": файл →
// диск → ключ в базата → старият файл се трие. Приема файл, никога ключ.

import { logUnexpected } from '@/lib/log-unexpected';
import { db, ImageError } from '@/modules/core';
import { isOrgMember, ProfileError } from '@/modules/platform';

import { requireCurrent } from '../../current';
import { imageUploadLimit, userActionLimit } from '../../rate-limit';
import {
  clearProfileImage,
  profileImageArgsSchema,
  readImageFile,
  storeProfileImage,
} from './profile-write';

interface Failure {
  readonly ok: false;
  readonly message: string;
}

export type UploadProfileImageResult =
  { readonly ok: true; readonly key: string } | Failure;
export type RemoveProfileImageResult = { readonly ok: true } | Failure;

const failure = (message: string): Failure => ({ ok: false, message });

const ID_INVALID = 'Профилът не съществува.';
const NO_ACCESS = 'Нямаш достъп до тази организация.';
const FAILED = 'Изображението не беше записано — опитай пак след малко.';

/** Общият таван първо; качването има и свой (sharp + диск), 20/час. */
async function authorize(): Promise<{ orgId: string } | { message: string }> {
  const { user, org } = await requireCurrent();
  const limited =
    (await userActionLimit(user.id)) ?? (await imageUploadLimit(user.id));
  if (limited !== null) return { message: limited };
  if (!(await isOrgMember(db, org.id, user.id))) return { message: NO_ACCESS };
  return { orgId: org.id };
}

export async function uploadProfileImageAction(
  profileId: unknown,
  kind: unknown,
  formData: FormData,
): Promise<UploadProfileImageResult> {
  const args = profileImageArgsSchema.safeParse({ profileId, kind });
  if (!args.success) return failure(ID_INVALID);
  const read = readImageFile(formData);
  if ('message' in read) return failure(read.message);

  // `redirect` при липсваща сесия хвърля — затова е извън `try`.
  const auth = await authorize();
  if ('message' in auth) return failure(auth.message);

  try {
    const target = { ...args.data, orgId: auth.orgId };
    return { ok: true, key: await storeProfileImage(target, read.file) };
  } catch (error) {
    if (error instanceof ImageError || error instanceof ProfileError) {
      return failure(error.message);
    }
    logUnexpected('uploadProfileImageAction', error);
    return failure(FAILED);
  }
}

export async function removeProfileImageAction(
  profileId: unknown,
  kind: unknown,
): Promise<RemoveProfileImageResult> {
  const args = profileImageArgsSchema.safeParse({ profileId, kind });
  if (!args.success) return failure(ID_INVALID);

  const { user, org } = await requireCurrent();
  const limited = await userActionLimit(user.id);
  if (limited !== null) return failure(limited);

  try {
    if (!(await isOrgMember(db, org.id, user.id))) return failure(NO_ACCESS);
    await clearProfileImage({ ...args.data, orgId: org.id });
    return { ok: true };
  } catch (error) {
    if (error instanceof ProfileError) return failure(error.message);
    logUnexpected('removeProfileImageAction', error);
    return failure(FAILED);
  }
}
