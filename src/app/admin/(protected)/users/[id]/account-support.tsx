'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';

import {
  changeLoginEmailAction,
  createPasswordLinkAction,
  sendPasswordLinkAction,
} from './actions';

type Props = Readonly<{ userId: string; email: string }>;

const OFFLINE: Notice = {
  ok: false,
  message: 'Няма връзка със сървъра — презареди страницата и провери.',
};

type Notice = Readonly<{ ok: boolean; message: string }>;

function NoticeText({ notice }: Readonly<{ notice: Notice | null }>) {
  if (notice === null) return null;
  return (
    <p
      role={notice.ok ? 'status' : 'alert'}
      className={notice.ok ? 'text-success-ink text-sm' : 'text-danger text-sm'}
    >
      {notice.message}
    </p>
  );
}

export function PasswordHelp({ userId, email }: Props) {
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [url, setUrl] = useState<string | null>(null);

  // Всеки нов линк убива предишния — показаният вече не важи.
  async function run(action: () => Promise<void>): Promise<void> {
    setPending(true);
    setNotice(null);
    setUrl(null);
    try {
      await action();
    } catch {
      setNotice(OFFLINE);
    } finally {
      setPending(false);
    }
  }

  const send = () =>
    run(async () => setNotice(await sendPasswordLinkAction(userId)));
  const show = () =>
    run(async () => {
      const result = await createPasswordLinkAction(userId);
      if (result.ok) setUrl(result.url);
      else setNotice(result);
    });

  return (
    <div className="flex flex-col gap-3">
      <p className="text-text-muted text-sm">
        Клиентът сам избира новата си парола от линк, валиден 24 часа и само
        веднъж. Старата парола работи, докато не я смени.
      </p>
      <div className="flex flex-wrap gap-3">
        <Button disabled={pending} onClick={() => void send()}>
          Изпрати линк на {email}
        </Button>
        <Button
          variant="secondary"
          disabled={pending}
          onClick={() => void show()}
        >
          Покажи линк
        </Button>
      </div>
      {url !== null && (
        <Field
          label="Линк за нова парола"
          type="text"
          readOnly
          value={url}
          note="Който има линка, влиза в акаунта. Прати го само на клиента."
          onFocus={(event) => event.target.select()}
        />
      )}
      <NoticeText notice={notice} />
    </div>
  );
}

export function LoginEmailHelp({ userId, email }: Props) {
  const [value, setValue] = useState('');
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  async function confirm(): Promise<void> {
    setPending(true);
    try {
      const result = await changeLoginEmailAction(userId, value);
      setNotice(result);
      if (result.ok) setValue('');
    } catch {
      setNotice(OFFLINE);
    } finally {
      setPending(false);
      setOpen(false);
    }
  }

  return (
    <form
      className="flex flex-col gap-3"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        setNotice(null);
        setOpen(true);
      }}
    >
      <div className="flex flex-wrap items-end gap-3">
        <Field
          label="Нов имейл за вход"
          type="email"
          autoComplete="off"
          width="medium"
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
        <Button
          type="submit"
          variant="secondary"
          disabled={pending || value.trim() === ''}
        >
          Смени имейла
        </Button>
      </div>
      <NoticeText notice={notice} />
      <ConfirmDialog
        open={open}
        title="Да сменя ли имейла за вход?"
        description={`${email} → ${value.trim()}. Клиентът излиза от всички устройства и влиза с новия имейл и същата парола. Увери се, че говориш със собственика на акаунта; ако друг знае паролата, прати и линк за нова.`}
        confirmLabel="Смени имейла"
        pending={pending}
        onConfirm={() => void confirm()}
        onClose={() => {
          if (!pending) setOpen(false);
        }}
      />
    </form>
  );
}
