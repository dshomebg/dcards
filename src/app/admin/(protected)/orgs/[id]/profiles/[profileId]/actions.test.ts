import { beforeEach, describe, expect, it, vi } from 'vitest';

import { toFormValues } from '@/app/app/(protected)/profiles/[id]/schema';
import { testProfile } from '@/app/app/(protected)/profiles/[id]/test-fixtures';
import type * as Platform from '@/modules/platform';

const getCurrentAdmin = vi.hoisted(() => vi.fn());
const platform = vi.hoisted(() => ({
  recordAdminAction: vi.fn(),
  updateProfile: vi.fn(),
  replaceProfileLinks: vi.fn(),
  setProfileImage: vi.fn(),
}));
const files = vi.hoisted(() => ({ deleteFilesQuietly: vi.fn() }));
const consume = vi.hoisted(() => vi.fn());
const tx = vi.hoisted(() => ({ tx: true }));

vi.mock('@/modules/auth', () => ({ getCurrentAdmin }));
vi.mock('@/lib/delete-files', () => files);
vi.mock('@/modules/core', async () => ({
  db: { transaction: (fn: (executor: object) => unknown) => fn(tx) },
  rateLimit: { consume },
  putObject: vi.fn(),
  createObjectKey: () => 'photos/new.webp',
  ...(await vi.importActual('@/modules/core/rate-limit/policy')),
  ...(await vi.importActual('@/modules/core/image/process')),
  processPhoto: () => Promise.resolve(Buffer.from('w')),
}));
vi.mock('@/modules/platform', async (importOriginal) => ({
  ...(await importOriginal<typeof Platform>()),
  ...platform,
}));
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT:${to}`);
  },
}));

const { ProfileError } = await import('@/modules/platform');
const {
  removeClientProfileImageAction,
  saveClientProfileAction,
  uploadClientProfileImageAction,
} = await import('./actions');

const ORG = '019969a0-0000-7000-8000-00000000000a';
const PROFILE = '019969a0-0000-7000-8000-0000000000aa';
const values = toFormValues(testProfile());

function photo(): FormData {
  const data = new FormData();
  data.set('file', new File(['x'], 'a.png', { type: 'image/png' }));
  return data;
}

const calls = [
  () => saveClientProfileAction(ORG, PROFILE, values),
  () => uploadClientProfileImageAction(ORG, PROFILE, 'photo', photo()),
  () => removeClientProfileImageAction(ORG, PROFILE, 'photo'),
];

beforeEach(() => {
  vi.resetAllMocks();
  getCurrentAdmin.mockResolvedValue({ id: 'admin-1' });
  platform.updateProfile.mockResolvedValue(testProfile());
  platform.replaceProfileLinks.mockResolvedValue([]);
  platform.setProfileImage.mockResolvedValue('photos/old.webp');
  consume.mockResolvedValue({ allowed: true, retryAfterSec: 0 });
});

describe('client profile actions', () => {
  it.each(calls)('need an admin (%#)', async (call) => {
    getCurrentAdmin.mockResolvedValue(null);
    await expect(call()).rejects.toThrow('REDIRECT:/admin/login');
    expect(platform.updateProfile).not.toHaveBeenCalled();
    expect(platform.setProfileImage).not.toHaveBeenCalled();
  });

  it.each(calls)(
    'write scoped to the org and log in the same tx (%#)',
    async (call) => {
      expect((await call()).ok).toBe(true);
      expect(platform.recordAdminAction).toHaveBeenCalledTimes(1);
      expect(platform.recordAdminAction).toHaveBeenCalledWith(
        tx,
        expect.objectContaining({
          adminId: 'admin-1',
          orgId: ORG,
          profileId: PROFILE,
        }),
      );
    },
  );

  it('refuses a profile of another org and leaves no log', async () => {
    platform.updateProfile.mockRejectedValue(
      new ProfileError('profile_not_found'),
    );
    const result = await saveClientProfileAction(ORG, PROFILE, values);
    expect(result.ok).toBe(false);
    expect(platform.recordAdminAction).not.toHaveBeenCalled();
  });

  it('removes the new file when the write fails', async () => {
    platform.setProfileImage.mockRejectedValue(
      new ProfileError('profile_not_found'),
    );
    const result = await uploadClientProfileImageAction(
      ORG,
      PROFILE,
      'photo',
      photo(),
    );
    expect(result.ok).toBe(false);
    expect(files.deleteFilesQuietly).toHaveBeenCalledWith(['photos/new.webp']);
  });

  it('stops at bad input and at the limit', async () => {
    expect((await saveClientProfileAction('x', PROFILE, values)).ok).toBe(
      false,
    );
    expect(getCurrentAdmin).not.toHaveBeenCalled();
    consume.mockResolvedValue({ allowed: false, retryAfterSec: 9 });
    expect((await saveClientProfileAction(ORG, PROFILE, values)).ok).toBe(
      false,
    );
    expect(platform.updateProfile).not.toHaveBeenCalled();
  });
});
