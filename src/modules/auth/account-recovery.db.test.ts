import { afterAll, describe, expect, it, vi } from 'vitest';

import { db } from '@/modules/core';

const reset = vi.hoisted(() => ({ takePasswordResetToken: vi.fn() }));
vi.mock('./password-reset', () => reset);

const { changeLoginEmail, resetPasswordByToken } =
  await import('./account-recovery');
const { verifyPassword } = await import('./password');
const { findById, markEmailVerified } = await import('./user.repository');
const { createUser } = await import('./user.service');

afterAll(async () => {
  await db.$client.end({ timeout: 5 });
});

const create = (email: string, isAdmin = false) =>
  createUser(db, { email, password: 'old-secret-1', name: 'T', isAdmin });

async function passwordIs(id: string, password: string): Promise<boolean> {
  const user = await findById(db, id);
  return user !== null && verifyPassword(user.passwordHash, password);
}

describe('resetPasswordByToken', () => {
  it('replaces the password of the token owner', async () => {
    const user = await create('reset@example.bg');
    reset.takePasswordResetToken.mockResolvedValueOnce(user.id);
    const result = await resetPasswordByToken(db, 't', 'new-secret-22');
    expect(result?.id).toBe(user.id);
    expect(result).not.toHaveProperty('passwordHash');
    expect(await passwordIs(user.id, 'new-secret-22')).toBe(true);
    expect(await passwordIs(user.id, 'old-secret-1')).toBe(false);
  });

  it('does nothing for a dead token or an admin', async () => {
    reset.takePasswordResetToken.mockResolvedValueOnce(null);
    expect(await resetPasswordByToken(db, 't', 'new-secret-22')).toBeNull();

    const admin = await create('reset-admin@example.bg', true);
    reset.takePasswordResetToken.mockResolvedValueOnce(admin.id);
    expect(await resetPasswordByToken(db, 't', 'new-secret-22')).toBeNull();
    expect(await passwordIs(admin.id, 'old-secret-1')).toBe(true);
  });
});

describe('changeLoginEmail', () => {
  it('stores lower case and drops the verification of the old address', async () => {
    const user = await create('typo@gamail.example');
    await markEmailVerified(db, user.id, user.email);
    expect(await changeLoginEmail(db, user.id, 'Right@Example.bg')).toBe('ok');
    const after = await findById(db, user.id);
    expect(after?.email).toBe('right@example.bg');
    expect(after?.emailVerifiedAt).toBeNull();
  });

  it('reports a taken email and leaves the outer transaction usable', async () => {
    const user = await create('mover@example.bg');
    await create('taken@example.bg');
    const result = await db.transaction(async (tx) => {
      const changed = await changeLoginEmail(tx, user.id, 'TAKEN@example.bg');
      expect((await findById(tx, user.id))?.email).toBe('mover@example.bg');
      return changed;
    });
    expect(result).toBe('email_taken');
  });

  it('never touches an admin', async () => {
    const admin = await create('boss@example.bg', true);
    expect(await changeLoginEmail(db, admin.id, 'x@example.bg')).toBe(
      'not_found',
    );
  });
});
