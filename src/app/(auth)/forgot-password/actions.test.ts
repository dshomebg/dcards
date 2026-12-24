import { beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({
  findUserByEmail: vi.fn(),
  issuePasswordResetUrl: vi.fn(),
}));
const consume = vi.hoisted(() => vi.fn());
const sendMail = vi.hoisted(() => vi.fn());
const jobs = vi.hoisted(() => [] as (() => Promise<void>)[]);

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
  sendMail,
  ...(await vi.importActual('@/modules/core/rate-limit/policy')),
}));
vi.mock('next/headers', () => ({
  headers: () => Promise.resolve(new Headers()),
}));
vi.mock('next/server', () => ({
  after: (job: () => Promise<void>) => jobs.push(job),
}));

const { forgotPasswordAction } = await import('./actions');

const URL = 'https://x.bg/reset-password?token=t';

beforeEach(() => {
  vi.resetAllMocks();
  jobs.length = 0;
  consume.mockResolvedValue({ allowed: true, retryAfterSec: 0 });
  auth.findUserByEmail.mockResolvedValue({
    id: 'u1',
    email: 'a@x.bg',
    isAdmin: false,
  });
  auth.issuePasswordResetUrl.mockResolvedValue(URL);
});

describe('forgotPasswordAction', () => {
  it('mails the link to the stored address, after the response', async () => {
    expect(await forgotPasswordAction(' A@x.bg ')).toEqual({ ok: true });
    expect(auth.findUserByEmail).not.toHaveBeenCalled();
    await jobs[0]?.();
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'a@x.bg',
        text: expect.stringContaining(URL),
      }),
    );
  });

  it.each([null, { id: 'u2', email: 'boss@x.bg', isAdmin: true }])(
    'answers the same for an unknown email and an admin, without mail (%#)',
    async (user) => {
      auth.findUserByEmail.mockResolvedValue(user);
      expect(await forgotPasswordAction('a@x.bg')).toEqual({ ok: true });
      expect(jobs).toHaveLength(1);
      await jobs[0]?.();
      expect(auth.issuePasswordResetUrl).not.toHaveBeenCalled();
      expect(sendMail).not.toHaveBeenCalled();
    },
  );

  it('stops at a bad email and at either limit', async () => {
    expect((await forgotPasswordAction('x')).ok).toBe(false);
    expect(consume).not.toHaveBeenCalled();

    const refused = { allowed: false, retryAfterSec: 60 };
    consume.mockResolvedValueOnce(refused);
    expect((await forgotPasswordAction('a@x.bg')).ok).toBe(false);
    expect(consume.mock.calls).toEqual([
      ['rl:password-forgot:ip:203.0.113.9', 5, 900],
    ]);
    consume.mockResolvedValueOnce({ allowed: true, retryAfterSec: 0 });
    consume.mockResolvedValueOnce(refused);
    expect((await forgotPasswordAction('a@x.bg')).ok).toBe(false);
    expect(consume).toHaveBeenLastCalledWith(
      'rl:password-forgot:email:a@x.bg',
      3,
      3600,
    );
    expect(jobs).toHaveLength(0);
  });

  it('swallows a failure in the background', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    auth.issuePasswordResetUrl.mockRejectedValue(new Error('redis'));
    await forgotPasswordAction('a@x.bg');
    await expect(jobs[0]?.()).resolves.toBeUndefined();
  });
});
