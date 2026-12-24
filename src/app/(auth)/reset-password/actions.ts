'use server';

import { headers } from 'next/headers';
import { after } from 'next/server';

import { logUnexpected } from '@/lib/log-unexpected';
import {
  passwordChangedMail,
  type PublicUser,
  resetPasswordByToken,
  resetPasswordSchema,
  revokeAllSessions,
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

export type ResetPasswordResult =
  { readonly ok: true } | { readonly ok: false; readonly message: string };

const failure = (message: string): ResetPasswordResult => ({
  ok: false,
  message,
});

async function limited(): Promise<string | null> {
  const { limit, windowSec } = RATE_POLICY.passwordResetIp;
  const ip = clientIpFrom(await headers());
  const result = await rateLimit.consume(
    rateKey.passwordResetIp(ip),
    limit,
    windowSec,
  );
  return result.allowed ? null : tooManyMessage(result.retryAfterSec);
}

/** Без вход: токенът е правото. Не влиза автоматично — клиентът пробва паролата. */
export async function resetPasswordAction(
  token: unknown,
  input: unknown,
): Promise<ResetPasswordResult> {
  const parsed = resetPasswordSchema.safeParse(input);
  if (typeof token !== 'string' || !parsed.success) {
    return failure(parsed.error?.issues[0]?.message ?? 'Невалидни данни.');
  }
  const refusal = await limited();
  if (refusal !== null) return failure(refusal);

  let user: PublicUser | null;
  try {
    user = await resetPasswordByToken(db, token, parsed.data.newPassword);
  } catch (error) {
    logUnexpected('resetPasswordAction', error);
    return failure('Паролата не беше сменена — поискай нов линк и опитай пак.');
  }
  if (user === null) {
    return failure('Линкът е невалиден, изтекъл или вече използван.');
  }

  // Паролата вече е сменена — паднал Redis тук не бива да я „връща" като грешка.
  try {
    await revokeAllSessions(user.id);
  } catch (error) {
    logUnexpected('resetPasswordAction: revokeAllSessions', error);
  }
  const { email } = user;
  after(async () => {
    const { APP_NAME, APP_URL } = env();
    const mail = passwordChangedMail({ appName: APP_NAME, appUrl: APP_URL });
    await sendMail({ to: email, ...mail });
  });
  return { ok: true };
}
