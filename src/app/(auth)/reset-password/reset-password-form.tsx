'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { Button, buttonStyles } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { type ResetPasswordInput, resetPasswordSchema } from '@/modules/auth';

import { resetPasswordAction } from './actions';

type Props = Readonly<{ token: string }>;

export function ResetPasswordForm({ token }: Props) {
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { newPassword: '', confirmPassword: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result = await resetPasswordAction(token, values);
      if (result.ok) setDone(true);
      else setFormError(result.message);
    } catch {
      setFormError('Няма връзка — опитай пак.');
    }
  });

  if (done) {
    return (
      <div className="flex flex-col gap-4">
        <p role="status" className="text-success-ink text-sm">
          Паролата е сменена. Влез с новата.
        </p>
        <Link href="/login" className={buttonStyles()}>
          Вход
        </Link>
      </div>
    );
  }

  return (
    <form
      method="post"
      onSubmit={(event) => void onSubmit(event)}
      className="flex flex-col gap-4"
      noValidate
    >
      <Field
        label="Нова парола"
        type="password"
        autoComplete="new-password"
        hint="Поне 8 знака."
        error={errors.newPassword?.message}
        {...register('newPassword')}
      />
      <Field
        label="Повтори новата парола"
        type="password"
        autoComplete="new-password"
        error={errors.confirmPassword?.message}
        {...register('confirmPassword')}
      />
      {formError !== null && (
        <p role="alert" className="text-danger text-sm">
          {formError}
        </p>
      )}
      <Button type="submit" disabled={isSubmitting} className="mt-2">
        {isSubmitting ? 'Записване…' : 'Запази паролата'}
      </Button>
    </form>
  );
}
