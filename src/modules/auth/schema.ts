import { z } from 'zod';

/** Една схема за формата и за action-а — двете страни не могат да се разминат. */
export const signInSchema = z.object({
  email: z.email('Въведи валиден имейл.').max(254),
  password: z.string().min(1, 'Въведи парола.').max(256),
});

export type SignInInput = z.infer<typeof signInSchema>;

export const registerSchema = z.object({
  name: z.string().trim().min(1, 'Въведи име.').max(120, 'Твърде дълго име.'),
  email: z.email('Въведи валиден имейл.').max(254),
  password: z
    .string()
    .min(8, 'Паролата трябва да е поне 8 знака.')
    .max(256, 'Твърде дълга парола.'),
});

export type RegisterInput = z.infer<typeof registerSchema>;

/** Границите на новата парола са тези на `registerSchema.password` (DAT-8). */
export const changePasswordInputSchema = z.object({
  currentPassword: z.string().min(1, 'Въведи текущата парола.').max(256),
  newPassword: z
    .string()
    .min(8, 'Паролата трябва да е поне 8 знака.')
    .max(256, 'Твърде дълга парола.'),
});

/** Новата парола от линка — без текущата, нея клиентът я е забравил. */
export const resetPasswordSchema = z
  .object({
    newPassword: changePasswordInputSchema.shape.newPassword,
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Паролите не съвпадат.',
    path: ['confirmPassword'],
  });

export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export const loginEmailSchema = z
  .string()
  .trim()
  .max(254, 'Твърде дълъг имейл.')
  .pipe(z.email('Въведи валиден имейл.'));

export type ChangePasswordInput = z.infer<typeof changePasswordInputSchema>;

// Само картата и поканата — не произволен вътрешен път: „/app" и подобни се
// достигат и без `?next=`, а всичко друго е open redirect.
const NEXT_PATH_PATTERNS = [
  /^\/c\/[A-Za-z0-9]{6,8}$/,
  /^\/invite\?token=[A-Za-z0-9_-]{43}$/,
];

/** Накъде след вход/регистрация: `/c/{id}`, `/invite?token=…` или `null` (→ `/app`). */
export function safeNextPath(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  return NEXT_PATH_PATTERNS.some((pattern) => pattern.test(raw)) ? raw : null;
}

/** Каквото носи сесията — публичното от реда в `users`, без роля (AUTH-7). */
export interface SessionUser {
  readonly id: string;
  readonly email: string;
  readonly name: string;
}

// Админът е същият ред със същата сесия — името остава за админския код.
export type Admin = SessionUser;
