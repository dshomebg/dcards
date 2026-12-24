// Общият запис за клиента (`/app`) и админа (`/admin`). Правата са на action-а:
// тук `orgId` вече е проверен. Не е `'use server'` — иначе би бил достъпен отвън.

import { z } from 'zod';

import { deleteFilesQuietly } from '@/lib/delete-files';
import {
  createObjectKey,
  db,
  type DbExecutor,
  IMAGE_MAX_BYTES,
  processLogo,
  processPhoto,
  putObject,
} from '@/modules/core';
import {
  PROFILE_IMAGE_KINDS,
  type ProfileEditDto,
  type ProfileImageKind,
  replaceProfileLinks,
  setProfileImage,
  updateProfile,
} from '@/modules/platform';

import type { ProfileFormValues } from './schema';

/** Празното поле във формата е `''`; в базата е `null`, за да не се рендира. */
const emptyToNull = (value: string): string | null =>
  value === '' ? null : value;

function toServiceInput(values: ProfileFormValues) {
  return {
    fields: {
      slug: values.slug,
      firstName: values.firstName,
      lastName: values.lastName,
      title: emptyToNull(values.title),
      company: emptyToNull(values.company),
      bio: emptyToNull(values.bio),
      // Pro полетата се гейтват в `updateProfile` по плана — action-ът ги подава както са.
      theme: values.theme,
      isPublic: values.isPublic,
    },
    links: values.links.map((link) => ({
      type: link.type,
      value: link.value,
      label: emptyToNull(link.label),
      isVisible: link.isVisible,
    })),
  };
}

/** Полета + линкове; извикващият подава транзакция, за да няма полузаписан профил. */
export async function writeProfile(
  tx: DbExecutor,
  orgId: string,
  profileId: string,
  values: ProfileFormValues,
): Promise<ProfileEditDto> {
  const { fields, links } = toServiceInput(values);
  const updated = await updateProfile(tx, orgId, profileId, fields);
  const saved = await replaceProfileLinks(tx, orgId, profileId, links);
  return { ...updated, links: saved };
}

export const profileImageArgsSchema = z.object({
  profileId: z.uuid(),
  kind: z.enum(PROFILE_IMAGE_KINDS),
});

/** Файлът от формата или съобщение за отказ — преди лимита, не струва нищо. */
export function readImageFile(
  formData: FormData,
): { readonly file: File } | { readonly message: string } {
  const file = formData.get('file');
  if (!(file instanceof File) || file.size === 0) {
    return { message: 'Избери файл с изображение.' };
  }
  return file.size > IMAGE_MAX_BYTES
    ? { message: 'Файлът е до 2 MB.' }
    : { file };
}

export interface ProfileImageTarget {
  readonly orgId: string;
  readonly profileId: string;
  readonly kind: ProfileImageKind;
}

/** Записът на админския дневник — в същата транзакция като ключа. */
type OnSaved = (tx: DbExecutor) => Promise<void>;

async function replaceKey(
  target: ProfileImageTarget,
  key: string | null,
  onSaved?: OnSaved,
): Promise<void> {
  const previous = await db.transaction(async (tx) => {
    const old = await setProfileImage(tx, { ...target, key });
    await onSaved?.(tx);
    return old;
  });
  await deleteFilesQuietly([previous]);
}

const PROCESS = { photo: processPhoto, logo: processLogo } as const;
const FOLDER = { photo: 'photos', logo: 'logos' } as const;

export async function storeProfileImage(
  target: ProfileImageTarget,
  file: File,
  onSaved?: OnSaved,
): Promise<string> {
  const webp = await PROCESS[target.kind](
    Buffer.from(await file.arrayBuffer()),
  );
  const key = createObjectKey(FOLDER[target.kind]);
  await putObject(key, webp);
  try {
    await replaceKey(target, key, onSaved);
    return key;
  } catch (error) {
    // Записът в базата не мина — новият файл не бива да остане сираче.
    await deleteFilesQuietly([key]);
    throw error;
  }
}

export function clearProfileImage(
  target: ProfileImageTarget,
  onSaved?: OnSaved,
): Promise<void> {
  return replaceKey(target, null, onSaved);
}
