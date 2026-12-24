import type { Metadata } from 'next';
import Link from 'next/link';

import { logUnexpected } from '@/lib/log-unexpected';
import { isPasswordResetTokenLive } from '@/modules/auth';

import { ResetPasswordForm } from './reset-password-form';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Нова парола',
  robots: { index: false, follow: false },
  // Токенът е в адреса — не бива да тръгва към друга страница.
  referrer: 'no-referrer',
};

type Props = Readonly<{
  searchParams: Promise<{ token?: string | string[] }>;
}>;

async function liveToken(token: unknown): Promise<string | null> {
  try {
    return typeof token === 'string' && (await isPasswordResetTokenLive(token))
      ? token
      : null;
  } catch (error) {
    logUnexpected('reset-password', error);
    return null;
  }
}

export default async function ResetPasswordPage(props: Props) {
  const token = await liveToken((await props.searchParams).token);

  return (
    <main className="flex min-h-dvh items-center justify-center px-6 py-12">
      <div className="flex w-full max-w-sm flex-col gap-4">
        <h1 className="text-xl font-semibold">
          {token === null ? 'Линкът е невалиден или изтекъл' : 'Нова парола'}
        </h1>
        {token === null ? (
          <p className="text-text-muted text-sm">
            Линкът важи 24 часа и само за една смяна.{' '}
            <Link href="/forgot-password" className="text-brand underline">
              Поискай нов
            </Link>
          </p>
        ) : (
          <ResetPasswordForm token={token} />
        )}
      </div>
    </main>
  );
}
