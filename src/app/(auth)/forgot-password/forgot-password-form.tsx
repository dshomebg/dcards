'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';

import { forgotPasswordAction } from './actions';

export function ForgotPasswordForm() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);

  async function submit(): Promise<void> {
    setPending(true);
    setError(undefined);
    try {
      const result = await forgotPasswordAction(email);
      if (result.ok) setDone(true);
      else setError(result.message);
    } catch {
      setError('Няма връзка — опитай пак.');
    } finally {
      setPending(false);
    }
  }

  if (done) {
    return (
      <div className="flex flex-col items-start gap-4">
        <p role="status" className="text-sm">
          Ако има акаунт с имейл {email.trim()}, до няколко минути ще получиш
          писмо с линк за нова парола. Провери и папката за спам. При няколко
          писма важи само последното.
        </p>
        <Button variant="secondary" onClick={() => setDone(false)}>
          Опитай с друг имейл
        </Button>
      </div>
    );
  }

  return (
    <form
      method="post"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      className="flex flex-col gap-4"
      noValidate
    >
      <Field
        label="Имейл"
        name="email"
        type="email"
        autoComplete="username"
        autoFocus
        value={email}
        error={error}
        onChange={(event) => setEmail(event.target.value)}
      />
      <Button type="submit" disabled={pending} className="mt-2">
        {pending ? 'Изпращане…' : 'Изпрати линк'}
      </Button>
    </form>
  );
}
