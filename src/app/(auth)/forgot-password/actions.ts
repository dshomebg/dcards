'use server';

import { headers } from 'next/headers';
import { after } from 'next/server';

import { logUnexpected } from '@/lib/log-unexpected';
import {
  findUserByEmail,
  issuePasswordResetUrl,
  loginEmailSchema,
  passwordResetMail,
} from '@/modules/auth';
import {
  clientIpFrom,
  db,
  env,
  RATE_POLICY,
  rateKey,
  rateLimit,
  sendMail,
  tooManyMessage,
} from '@/modules/core';

export type ForgotPasswordResult =
  { readonly ok: true } | { readonly ok: false; readonly message: string };

const failure = (message: string): ForgotPasswordResult => ({
  ok: false,
  message,
});

/** IP-то първо: отказан IP не хаби броячите на чужди имейли. */
async function limited(email: string): Promise<string | null> {
  const ip = clientIpFrom(await headers());
  const checks = [
    [rateKey.passwordForgotIp(ip), RATE_POLICY.passwordForgotIp],
    [rateKey.passwordForgotEmail(email), RATE_POLICY.passwordForgotEmail],
  ] as const;
  for (const [key, { limit, windowSec }] of checks) {
    const result = await rateLimit.consume(key, limit, windowSec);
    if (!result.allowed) return tooManyMessage(result.retryAfterSec);
  }
  return null;
}

/** Админът е изключен: паролата му не се сменя с линк (AUTH-15). */
async function sendLink(email: string): Promise<void> {
  try {
    const user = await findUserByEmail(db, email);
    if (user === null || user.isAdmin) return;
    const { APP_NAME, APP_URL } = env();
    const resetUrl = await issuePasswordResetUrl(user.id, APP_URL);
    const mail = passwordResetMail({ appName: APP_NAME, resetUrl });
    await sendMail({ to: user.email, ...mail });
  } catch (error) {
    logUnexpected('forgotPasswordAction', error);
  }
}

/**
 * Един отговор за познат и непознат имейл, а търсенето е СЛЕД него — нито
 * текстът, нито времето издават кой има акаунт.
 */
export async function forgotPasswordAction(
  input: unknown,
): Promise<ForgotPasswordResult> {
  const email = loginEmailSchema.safeParse(input);
  if (!email.success) {
    return failure(email.error.issues[0]?.message ?? 'Невалиден имейл.');
  }
  const refusal = await limited(email.data);
  if (refusal !== null) return failure(refusal);

  after(() => sendLink(email.data));
  return { ok: true };
}
