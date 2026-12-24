// Barrel на модула `auth` (ARC-2). Навън излиза само каквото е изброено тук.
// `createUser` НЕ излиза: приема `isAdmin` — само регистрацията и seed-ът го викат отвътре.

export {
  type AccountMail,
  type AccountMailOptions,
  loginEmailChangedMail,
  newLoginEmailMail,
  passwordChangedMail,
  passwordResetMail,
  type PasswordResetMailOptions,
  verifyEmailMail,
  type VerifyEmailMailOptions,
  welcomeMail,
  type WelcomeMailOptions,
} from './account-mail';
export {
  changeLoginEmail,
  type ChangeLoginEmailResult,
  resetPasswordByToken,
} from './account-recovery';
export {
  signIn,
  type SignInFailure,
  signOut,
  type SignOutFailure,
} from './actions';
export { getCurrentAdmin } from './current-admin';
export { getCurrentPublicUser, getCurrentUser } from './current-user';
export { issueVerificationUrl } from './email-verification';
export {
  isPasswordResetTokenLive,
  issuePasswordResetUrl,
  revokePasswordReset,
} from './password-reset';
export {
  type Admin,
  type ChangePasswordInput,
  changePasswordInputSchema,
  loginEmailSchema,
  type RegisterInput,
  registerSchema,
  type ResetPasswordInput,
  resetPasswordSchema,
  safeNextPath,
  type SessionUser,
  type SignInInput,
  signInSchema,
} from './schema';
export { revokeAllSessions, revokeOtherSessions } from './session';
export { searchUsers, type SearchUsersInput } from './user.repository';
export { type PublicUser } from './user.schema';
export {
  changePassword,
  type ChangePasswordResult,
  findUserByEmail,
  findUserById,
  verifyEmailByToken,
  type VerifyEmailResult,
} from './user.service';
export {
  register,
  type RegisterFailure,
  signInUser,
  signOutUser,
} from './user-actions';
