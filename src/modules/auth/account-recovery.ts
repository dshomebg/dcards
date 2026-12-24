// Възстановяване на достъп: нова парола с линк и смяна на имейла за вход.
// Без `session.ts` (`server-only`) — сесиите ги затваря извикващият action.

import { type DbExecutor, isUniqueViolation } from '@/modules/core';

import { hashPassword } from './password';
import { takePasswordResetToken } from './password-reset';
import {
  findById,
  updateLoginEmail,
  updatePasswordHash,
} from './user.repository';
import { type PublicUser, toPublicUser } from './user.schema';

/**
 * Връща потребителя или `null` (невалиден, изтекъл, ползван). Токенът изгаря
 * ПРЕДИ записа: при паднала база се иска нов линк, но никога не минава два пъти.
 */
export async function resetPasswordByToken(
  executor: DbExecutor,
  token: string,
  newPassword: string,
): Promise<PublicUser | null> {
  const userId = await takePasswordResetToken(token);
  if (userId === null) return null;

  const user = await findById(executor, userId);
  // Станал админ след издаването: админска парола не се сменя с линк.
  if (user === null || user.isAdmin) return null;

  const updated = await updatePasswordHash(
    executor,
    userId,
    await hashPassword(newPassword),
  );
  return updated ? toPublicUser(user) : null;
}

export type ChangeLoginEmailResult = 'ok' | 'email_taken' | 'not_found';

/** Новият адрес е непотвърден. Админ не се сменя оттук — дава `not_found`. */
export async function changeLoginEmail(
  executor: DbExecutor,
  userId: string,
  email: string,
): Promise<ChangeLoginEmailResult> {
  try {
    // Собствен savepoint: иначе отказът на индекса събаря транзакцията отвън.
    const updated = await executor.transaction((tx) =>
      updateLoginEmail(tx, userId, email),
    );
    return updated ? 'ok' : 'not_found';
  } catch (error) {
    if (isUniqueViolation(error)) return 'email_taken';
    throw error;
  }
}
