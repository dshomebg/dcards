'use server';

import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { z } from 'zod';

import { logUnexpected } from '@/lib/log-unexpected';
import {
  changeLoginEmail,
  type ChangeLoginEmailResult,
  findUserById,
  issuePasswordResetUrl,
  issueVerificationUrl,
  loginEmailChangedMail,
  loginEmailSchema,
  newLoginEmailMail,
  passwordResetMail,
  type PublicUser,
  revokeAllSessions,
  revokePasswordReset,
} from '@/modules/auth';
import { db, env, sendMail, tooManyMessage } from '@/modules/core';
import { recordAdminAction } from '@/modules/platform';

import { requireAdmin } from '../../current';
import { adminActionLimit } from '../../rate-limit';

interface Failure {
  readonly ok: false;
  readonly message: string;
}

export type SupportResult =
  { readonly ok: true; readonly message: string } | Failure;
export type PasswordLinkResult =
  { readonly ok: true; readonly url: string } | Failure;

const failure = (message: string): Failure => ({ ok: false, message });

const NOT_FOUND = 'Потребителят не съществува.';
const ADMIN_TARGET = 'Акаунт на админ не се променя оттук.';

interface Target {
  readonly adminId: string;
  readonly user: PublicUser;
}

/** Админ → лимит → клиент. `redirect` без админ хвърля — вика се извън `try`. */
async function loadTarget(userId: unknown): Promise<Target | Failure> {
  const id = z.uuid().safeParse(userId);
  if (!id.success) return failure(NOT_FOUND);
  const admin = await requireAdmin();
  const retryAfter = await adminActionLimit(admin.id);
  if (retryAfter !== null) return failure(tooManyMessage(retryAfter));

  try {
    const user = await findUserById(db, id.data);
    if (user === null) return failure(NOT_FOUND);
    return user.isAdmin ? failure(ADMIN_TARGET) : { adminId: admin.id, user };
  } catch (error) {
    logUnexpected('loadTarget', error);
    return failure('Нещо се обърка — опитай пак след малко.');
  }
}

/** Първо следата, после линкът: линк без запис в дневника не бива да има. */
async function issueLink(target: Target): Promise<PasswordLinkResult> {
  const { adminId, user } = target;
  try {
    await recordAdminAction(db, {
      action: 'password_link_issued',
      adminId,
      userId: user.id,
    });
    const url = await issuePasswordResetUrl(user.id, env().APP_URL);
    revalidatePath(`/admin/users/${user.id}`);
    return { ok: true, url };
  } catch (error) {
    logUnexpected('issueLink', error);
    return failure('Линкът не беше създаден — опитай пак след малко.');
  }
}

/** Линкът се показва на админа — за клиент, който не стига до пощата си. */
export async function createPasswordLinkAction(
  userId: unknown,
): Promise<PasswordLinkResult> {
  const target = await loadTarget(userId);
  return 'ok' in target ? target : issueLink(target);
}

/** Чака SMTP, а не `after`: админът трябва да знае дали писмото е тръгнало. */
export async function sendPasswordLinkAction(
  userId: unknown,
): Promise<SupportResult> {
  const target = await loadTarget(userId);
  if ('ok' in target) return target;
  const link = await issueLink(target);
  if (!link.ok) return link;

  const mail = passwordResetMail({
    appName: env().APP_NAME,
    resetUrl: link.url,
  });
  const sent = await sendMail({ to: target.user.email, ...mail });
  return sent
    ? { ok: true, message: `Линкът е изпратен на ${target.user.email}.` }
    : failure('Писмото не тръгна — използвай „Покажи линк".');
}

/** Старият и новият адрес научават; нов линк за потвърждение убива стария. */
async function notifyEmailChange(
  userId: string,
  previous: string,
  next: string,
): Promise<void> {
  const { APP_NAME, APP_URL } = env();
  const verifyUrl = await issueVerificationUrl(
    { id: userId, email: next },
    APP_URL,
  );
  await sendMail({
    to: next,
    ...newLoginEmailMail({
      appName: APP_NAME,
      appUrl: APP_URL,
      verifyUrl: verifyUrl ?? undefined,
    }),
  });
  await sendMail({
    to: previous,
    ...loginEmailChangedMail({ appName: APP_NAME }),
  });
}

async function writeEmail(
  { adminId, user }: Target,
  email: string,
): Promise<ChangeLoginEmailResult> {
  // Преди записа: линк, пратен на стария адрес, не бива да отваря акаунта после.
  await revokePasswordReset(user.id);
  return db.transaction(async (tx) => {
    const changed = await changeLoginEmail(tx, user.id, email);
    if (changed === 'ok') {
      await recordAdminAction(tx, {
        action: 'login_email_changed',
        adminId,
        userId: user.id,
      });
    }
    return changed;
  });
}

export async function changeLoginEmailAction(
  userId: unknown,
  input: unknown,
): Promise<SupportResult> {
  const email = loginEmailSchema.safeParse(input);
  if (!email.success) {
    return failure(email.error.issues[0]?.message ?? 'Невалиден имейл.');
  }
  const target = await loadTarget(userId);
  if ('ok' in target) return target;
  const { user } = target;
  const next = email.data.toLowerCase();
  if (next === user.email) return failure('Това е сегашният имейл.');

  let result: ChangeLoginEmailResult;
  try {
    result = await writeEmail(target, next);
  } catch (error) {
    logUnexpected('changeLoginEmailAction', error);
    return failure('Имейлът не беше сменен — опитай пак след малко.');
  }
  if (result === 'email_taken') {
    return failure(
      'Вече има акаунт с този имейл. Ако си дал линк за парола, създай нов.',
    );
  }
  if (result === 'not_found') return failure(NOT_FOUND);

  after(() => notifyEmailChange(user.id, user.email, next));
  revalidatePath(`/admin/users/${user.id}`);
  try {
    await revokeAllSessions(user.id);
    // Пак: линк, издаден по време на записа, е тръгнал към стария адрес.
    await revokePasswordReset(user.id);
  } catch (error) {
    logUnexpected('changeLoginEmailAction: revokeAllSessions', error);
    return failure(
      'Имейлът е сменен, но клиентът може още да е влязъл на стари устройства. Прати му линк за нова парола — тя ги затваря.',
    );
  }
  return { ok: true, message: `Клиентът вече влиза с ${next}.` };
}
