import type { Metadata } from 'next';
import Link from 'next/link';

import { env } from '@/modules/core';

import { ForgotPasswordForm } from './forgot-password-form';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Забравена парола',
  robots: { index: false, follow: false },
};

/**
 * Адресът от `MAIL_FROM` („Име <адрес>"), не `MAIL_ADMIN_TO` — вторият може да е
 * личната поща на собственика и не бива да стои на публична страница.
 */
function contactAddress(from: string | undefined): string | null {
  if (from === undefined) return null;
  const start = from.indexOf('<');
  return start === -1 ? from : from.slice(start + 1, from.indexOf('>', start));
}

export default function ForgotPasswordPage() {
  const contact = contactAddress(env().MAIL_FROM);
  return (
    <main className="flex min-h-dvh items-center justify-center px-6 py-12">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <header className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold">Забравена парола</h1>
          <p className="text-text-muted text-sm">
            Въведи имейла, с който влизаш. Ще ти пратим линк за нова парола.
          </p>
        </header>

        <ForgotPasswordForm />

        <p className="text-text-muted text-sm">
          {contact !== null && (
            <>
              Нямаш достъп до имейла си?{' '}
              <a href={`mailto:${contact}`} className="text-brand underline">
                Пиши ни
              </a>
              .{' '}
            </>
          )}
          <Link href="/login" className="text-brand underline">
            Обратно към входа
          </Link>
        </p>
      </div>
    </main>
  );
}
