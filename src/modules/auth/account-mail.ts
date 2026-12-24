// Писма за акаунта — чисти функции, без I/O. Без парола, без линк за вход с
// токен: само какво е станало и къде да реагираш.

export interface AccountMailOptions {
  readonly appName: string;
  readonly appUrl: string;
}

export interface AccountMail {
  readonly subject: string;
  readonly text: string;
}

export interface WelcomeMailOptions extends AccountMailOptions {
  /** Липсва при паднал Redis — писмото тръгва и без линк (AUTH-12). */
  readonly verifyUrl?: string;
}

const VERIFY_HINT = 'Потвърдете имейла си от този линк (валиден 24 часа):';

export function welcomeMail(
  name: string,
  { appName, appUrl, verifyUrl }: WelcomeMailOptions,
): AccountMail {
  const verifyLines =
    verifyUrl === undefined ? [] : ['', VERIFY_HINT, verifyUrl];
  return {
    subject: `Добре дошли в ${appName}`,
    text: [
      `Здравейте, ${name}!`,
      '',
      `Акаунтът ви в ${appName} е създаден с този имейл.`,
      `Профилите и картите са в ${appUrl}/app.`,
      ...verifyLines,
      '',
      'Ако не сте се регистрирали вие, отговорете на този имейл.',
    ].join('\n'),
  };
}

export interface VerifyEmailMailOptions {
  readonly appName: string;
  readonly verifyUrl: string;
}

/** Без име и имейл — само линкът; препратено писмо не издава нищо друго. */
export function verifyEmailMail({
  appName,
  verifyUrl,
}: VerifyEmailMailOptions): AccountMail {
  return {
    subject: `Потвърдете имейла си в ${appName}`,
    text: [
      VERIFY_HINT,
      verifyUrl,
      '',
      'Ако не сте поискали това, игнорирайте писмото.',
    ].join('\n'),
  };
}

export function passwordChangedMail({
  appName,
  appUrl,
}: AccountMailOptions): AccountMail {
  return {
    subject: `Паролата ви в ${appName} беше сменена`,
    text: [
      `Паролата на акаунта ви в ${appName} току-що беше сменена.`,
      'Другите ви сесии са затворени.',
      '',
      `Ако не сте били вие, отговорете на този имейл веднага — ${appUrl}.`,
    ].join('\n'),
  };
}

export interface PasswordResetMailOptions {
  readonly appName: string;
  readonly resetUrl: string;
}

export function passwordResetMail({
  appName,
  resetUrl,
}: PasswordResetMailOptions): AccountMail {
  return {
    subject: `Нова парола за ${appName}`,
    text: [
      'Изберете нова парола от този линк (валиден 24 часа, за еднократна употреба):',
      resetUrl,
      '',
      'Ако не сте искали нова парола, игнорирайте писмото — старата остава.',
    ].join('\n'),
  };
}

/** До СТАРИЯ адрес, без новия в текста: старият може вече да е на друг човек. */
export function loginEmailChangedMail({
  appName,
}: Pick<AccountMailOptions, 'appName'>): AccountMail {
  return {
    subject: `Имейлът за вход в ${appName} беше сменен`,
    text: [
      `Този адрес вече не е имейл за вход в ${appName}.`,
      'Смяната е направена от нашия екип.',
      '',
      'Ако не сте я искали, отговорете на този имейл веднага.',
    ].join('\n'),
  };
}

/** До НОВИЯ адрес. Линкът липсва при паднал Redis — както в `welcomeMail`. */
export function newLoginEmailMail({
  appName,
  appUrl,
  verifyUrl,
}: WelcomeMailOptions): AccountMail {
  const verifyLines =
    verifyUrl === undefined ? [] : ['', VERIFY_HINT, verifyUrl];
  return {
    subject: `Това е новият ви имейл за вход в ${appName}`,
    text: [
      `От днес влизате в ${appName} с този имейл: ${appUrl}/login`,
      'Паролата ви не е променена.',
      ...verifyLines,
      '',
      'Ако не очаквате това писмо, отговорете на него.',
    ].join('\n'),
  };
}
