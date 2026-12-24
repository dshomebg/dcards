import { beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({
  getCurrentAdmin: vi.fn(),
  findUserById: vi.fn(),
  changeLoginEmail: vi.fn(),
  issuePasswordResetUrl: vi.fn(),
  issueVerificationUrl: vi.fn(),
  revokeAllSessions: vi.fn(),
  revokePasswordReset: vi.fn(),
}));
const recordAdminAction = vi.hoisted(() => vi.fn());
const sendMail = vi.hoisted(() => vi.fn());
const consume = vi.hoisted(() => vi.fn());
const after = vi.hoisted(() => ({ jobs: [] as (() => Promise<void>)[] }));

vi.mock('@/modules/auth', async () => ({
  ...(await vi.importActual('@/modules/auth/account-mail')),
  ...(await vi.importActual('@/modules/auth/schema')),
  ...auth,
}));
vi.mock('@/modules/core', async () => ({
  db: { transaction: (fn: (tx: object) => unknown) => fn({ tx: true }) },
  env: () => ({ APP_NAME: 'DCARDS', APP_URL: 'https://x.bg' }),
  rateLimit: { consume },
  sendMail,
  ...(await vi.importActual('@/modules/core/rate-limit/policy')),
}));
vi.mock('@/modules/platform', () => ({ recordAdminAction }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('next/server', () => ({
  after: (job: () => Promise<void>) => after.jobs.push(job),
}));
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT:${to}`);
  },
}));

const {
  changeLoginEmailAction,
  createPasswordLinkAction,
  sendPasswordLinkAction,
} = await import('./actions');

const ID = '019969a0-0000-7000-8000-000000000002';
const URL = 'https://x.bg/reset-password?token=t';
const client = { id: ID, email: 'old@x.bg', name: 'К', isAdmin: false };

beforeEach(() => {
  vi.resetAllMocks();
  after.jobs.length = 0;
  auth.getCurrentAdmin.mockResolvedValue({ id: 'admin-1' });
  auth.findUserById.mockResolvedValue(client);
  auth.issuePasswordResetUrl.mockResolvedValue(URL);
  auth.issueVerificationUrl.mockResolvedValue('https://x.bg/verify');
  auth.changeLoginEmail.mockResolvedValue('ok');
  sendMail.mockResolvedValue(true);
  consume.mockResolvedValue({ allowed: true, retryAfterSec: 0 });
});

describe('every support action', () => {
  const calls = [
    () => createPasswordLinkAction(ID),
    () => sendPasswordLinkAction(ID),
    () => changeLoginEmailAction(ID, 'new@x.bg'),
  ];

  it.each(calls)('needs an admin (%#)', async (call) => {
    auth.getCurrentAdmin.mockResolvedValue(null);
    await expect(call()).rejects.toThrow('REDIRECT:/admin/login');
    expect(auth.findUserById).not.toHaveBeenCalled();
  });

  it.each(calls)(
    'refuses an admin account and a rate limit (%#)',
    async (call) => {
      auth.findUserById.mockResolvedValue({ ...client, isAdmin: true });
      expect((await call()).ok).toBe(false);
      consume.mockResolvedValue({ allowed: false, retryAfterSec: 5 });
      expect((await call()).ok).toBe(false);
      expect(auth.issuePasswordResetUrl).not.toHaveBeenCalled();
      expect(auth.changeLoginEmail).not.toHaveBeenCalled();
      expect(recordAdminAction).not.toHaveBeenCalled();
    },
  );
});

describe('password link', () => {
  it('is logged before it exists', async () => {
    expect(await createPasswordLinkAction(ID)).toEqual({ ok: true, url: URL });
    expect(recordAdminAction).toHaveBeenCalledWith(expect.anything(), {
      action: 'password_link_issued',
      adminId: 'admin-1',
      userId: ID,
    });

    auth.issuePasswordResetUrl.mockClear();
    recordAdminAction.mockRejectedValue(new Error('db'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await createPasswordLinkAction(ID)).ok).toBe(false);
    expect(auth.issuePasswordResetUrl).not.toHaveBeenCalled();
  });

  it('goes to the client and admits when the mail did not leave', async () => {
    const result = await sendPasswordLinkAction(ID);
    expect(result.ok).toBe(true);
    expect(JSON.stringify(result)).not.toContain('token');
    const [mail] = sendMail.mock.calls[0] as [{ to: string; text: string }];
    expect(mail.to).toBe('old@x.bg');
    expect(mail.text).toContain(URL);

    sendMail.mockResolvedValue(false);
    expect((await sendPasswordLinkAction(ID)).ok).toBe(false);
  });
});

describe('changeLoginEmailAction', () => {
  it('kills old links and sessions, logs, and tells both addresses', async () => {
    expect((await changeLoginEmailAction(ID, ' New@X.bg ')).ok).toBe(true);
    expect(auth.revokePasswordReset).toHaveBeenCalledWith(ID);
    expect(auth.changeLoginEmail).toHaveBeenCalledWith(
      { tx: true },
      ID,
      'new@x.bg',
    );
    expect(auth.revokeAllSessions).toHaveBeenCalledWith(ID);
    expect(recordAdminAction).toHaveBeenCalledTimes(1);

    await after.jobs[0]?.();
    expect(auth.issueVerificationUrl).toHaveBeenCalledWith(
      { id: ID, email: 'new@x.bg' },
      'https://x.bg',
    );
    const mails = sendMail.mock.calls.map(
      ([mail]) => mail as { to: string; text: string },
    );
    expect(mails.map((mail) => mail.to)).toEqual(['new@x.bg', 'old@x.bg']);
    expect(mails[1]?.text).not.toContain('new@x.bg');
  });

  it('refuses a bad, same or taken email without a log entry', async () => {
    expect((await changeLoginEmailAction(ID, 'x')).ok).toBe(false);
    expect((await changeLoginEmailAction(ID, 'OLD@x.bg')).ok).toBe(false);
    auth.changeLoginEmail.mockResolvedValue('email_taken');
    expect(await changeLoginEmailAction(ID, 'b@x.bg')).toEqual({
      ok: false,
      message: expect.stringContaining('Вече има акаунт с този имейл.'),
    });
    expect(recordAdminAction).not.toHaveBeenCalled();
    expect(auth.revokeAllSessions).not.toHaveBeenCalled();
    expect(after.jobs).toHaveLength(0);
  });
});
