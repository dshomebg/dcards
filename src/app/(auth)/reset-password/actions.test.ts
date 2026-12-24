import { beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({
  resetPasswordByToken: vi.fn(),
  revokeAllSessions: vi.fn(),
}));
const consume = vi.hoisted(() => vi.fn());
const after = vi.hoisted(() => vi.fn());

vi.mock('@/modules/auth', async () => ({
  ...(await vi.importActual('@/modules/auth/account-mail')),
  ...(await vi.importActual('@/modules/auth/schema')),
  ...auth,
}));
vi.mock('@/modules/core', async () => ({
  db: {},
  env: () => ({ APP_NAME: 'DCARDS', APP_URL: 'https://x.bg' }),
  clientIpFrom: () => '203.0.113.9',
  rateLimit: { consume },
  sendMail: vi.fn(),
  ...(await vi.importActual('@/modules/core/rate-limit/policy')),
}));
vi.mock('next/headers', () => ({
  headers: () => Promise.resolve(new Headers()),
}));
vi.mock('next/server', () => ({ after }));

const { resetPasswordAction } = await import('./actions');

const input = {
  newPassword: 'new-secret-22',
  confirmPassword: 'new-secret-22',
};

beforeEach(() => {
  vi.resetAllMocks();
  consume.mockResolvedValue({ allowed: true, retryAfterSec: 0 });
  auth.resetPasswordByToken.mockResolvedValue({ id: 'u1', email: 'a@x.bg' });
});

describe('resetPasswordAction', () => {
  it('changes the password, closes every session and notifies', async () => {
    expect(await resetPasswordAction('t', input)).toEqual({ ok: true });
    expect(auth.revokeAllSessions).toHaveBeenCalledWith('u1');
    expect(after).toHaveBeenCalledTimes(1);
  });

  it('checks input and limit before spending the token', async () => {
    const mismatch = { ...input, confirmPassword: 'x' };
    expect((await resetPasswordAction('t', mismatch)).ok).toBe(false);
    expect((await resetPasswordAction(null, input)).ok).toBe(false);
    consume.mockResolvedValue({ allowed: false, retryAfterSec: 60 });
    expect((await resetPasswordAction('t', input)).ok).toBe(false);
    expect(auth.resetPasswordByToken).not.toHaveBeenCalled();
  });

  it('refuses a dead token and survives a failed session cleanup', async () => {
    auth.resetPasswordByToken.mockResolvedValueOnce(null);
    expect((await resetPasswordAction('t', input)).ok).toBe(false);
    expect(auth.revokeAllSessions).not.toHaveBeenCalled();

    vi.spyOn(console, 'error').mockImplementation(() => {});
    auth.revokeAllSessions.mockRejectedValue(new Error('redis'));
    expect((await resetPasswordAction('t', input)).ok).toBe(true);
  });
});
