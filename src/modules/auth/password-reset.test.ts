import { beforeEach, describe, expect, it, vi } from 'vitest';

// Малък Redis в паметта: важното тук е животът на ключа, не извикванията.
const store = vi.hoisted(() => new Map<string, string>());
const ttl = vi.hoisted(() => new Map<string, number>());
vi.mock('@/modules/core', () => ({
  redis: {
    set: (key: string, value: string, _ex: string, seconds: number) => {
      store.set(key, value);
      ttl.set(key, seconds);
      return Promise.resolve('OK');
    },
    get: (key: string) => Promise.resolve(store.get(key) ?? null),
    del: (key: string) => Promise.resolve(store.delete(key) ? 1 : 0),
    // Единственият скрипт в модула: „ако е равно — изтрий".
    eval: (_script: string, _keys: number, key: string, value: string) =>
      Promise.resolve(store.get(key) === value && store.delete(key) ? 1 : 0),
  },
}));

const {
  isPasswordResetTokenLive,
  issuePasswordResetUrl,
  revokePasswordReset,
  takePasswordResetToken,
} = await import('./password-reset');

const USER = '019969a0-0000-7000-8000-000000000001';

async function issue(): Promise<string> {
  const url = new URL(await issuePasswordResetUrl(USER, 'https://x.bg'));
  expect(url.pathname).toBe('/reset-password');
  return url.searchParams.get('token') ?? '';
}

beforeEach(() => {
  store.clear();
  ttl.clear();
});

describe('password reset token', () => {
  it('never stores the secret and lives 24 hours', async () => {
    const token = await issue();
    const secret = token.split('.')[1] ?? '';
    expect(secret).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(JSON.stringify([...store])).not.toContain(secret);
    expect([...ttl.values()]).toEqual([86_400]);
  });

  it('survives a look but works exactly once', async () => {
    const token = await issue();
    expect(await isPasswordResetTokenLive(token)).toBe(true);
    expect(await isPasswordResetTokenLive(token)).toBe(true);
    expect(await takePasswordResetToken(token)).toBe(USER);
    expect(await takePasswordResetToken(token)).toBeNull();
  });

  it('a new link kills the old one, revoke kills the live one', async () => {
    const first = await issue();
    const second = await issue();
    expect(await takePasswordResetToken(first)).toBeNull();
    expect(await isPasswordResetTokenLive(second)).toBe(true);
    await revokePasswordReset(USER);
    expect(await takePasswordResetToken(second)).toBeNull();
  });

  it('a wrong secret or a malformed token does not burn the link', async () => {
    const token = await issue();
    expect(
      await takePasswordResetToken(`${USER}.${'a'.repeat(43)}`),
    ).toBeNull();
    expect(await takePasswordResetToken('*')).toBeNull();
    expect(await isPasswordResetTokenLive(['a'])).toBe(false);
    expect(await isPasswordResetTokenLive(token)).toBe(true);
  });
});
