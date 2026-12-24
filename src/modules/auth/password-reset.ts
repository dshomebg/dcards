// Линкът за нова парола: ЕДИН ключ на потребител с SHA-256 на тайната, затова
// втори жив линк не може да съществува. В Redis стои хешът: който чете Redis,
// не бива да може да влезе като клиента.

import { createHash, randomBytes } from 'node:crypto';

import { redis } from '@/modules/core';

const RESET_TTL_SECONDS = 60 * 60 * 24;

// `<userId>.<32 байта base64url>` — друго не стига до Redis.
const TOKEN_PATTERN = /^([0-9a-f-]{36})\.([A-Za-z0-9_-]{43})$/;

// Сверка и триене наведнъж: чужда тайна не изгаря линка, а два паралелни
// опита с вярната не минават и двата.
const TAKE_SCRIPT =
  "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end return 0";

const hashOf = (secret: string) =>
  createHash('sha256').update(secret).digest('hex');
const keyOf = (userId: string) => `password-reset:${userId}`;

function parseToken(
  token: string,
): { readonly userId: string; readonly hash: string } | null {
  const match = TOKEN_PATTERN.exec(token);
  if (match?.[1] === undefined || match[2] === undefined) return null;
  return { userId: match[1], hash: hashOf(match[2]) };
}

/** Нов линк; старият на същия потребител умира. Хвърля при паднал Redis. */
export async function issuePasswordResetUrl(
  userId: string,
  appUrl: string,
): Promise<string> {
  const secret = randomBytes(32).toString('base64url');
  await redis.set(keyOf(userId), hashOf(secret), 'EX', RESET_TTL_SECONDS);
  return `${appUrl}/reset-password?token=${userId}.${secret}`;
}

/** Само проверка — прегледът на линк във Viber също е GET и не бива да го изгаря. */
export async function isPasswordResetTokenLive(
  token: unknown,
): Promise<boolean> {
  const parsed = typeof token === 'string' ? parseToken(token) : null;
  if (parsed === null) return false;
  return (await redis.get(keyOf(parsed.userId))) === parsed.hash;
}

/** Изразходва линка: `userId` точно веднъж, после `null`. */
export async function takePasswordResetToken(
  token: string,
): Promise<string | null> {
  const parsed = parseToken(token);
  if (parsed === null) return null;
  const taken = await redis.eval(
    TAKE_SCRIPT,
    1,
    keyOf(parsed.userId),
    parsed.hash,
  );
  return taken === 1 ? parsed.userId : null;
}

/** Убива живия линк, ако има. Хвърля при паднал Redis. */
export async function revokePasswordReset(userId: string): Promise<void> {
  await redis.del(keyOf(userId));
}
