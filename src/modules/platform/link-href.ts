// `href` по тип линк (§ 3.7). Чисти функции — ползват се и от страницата, и от
// тестове без база. Само `http(s)` минава като URL: `javascript:`/`data:` → `null`.

import type { ProfileLinkType } from './profile.schema';

export const LINK_LABELS: Readonly<Record<ProfileLinkType, string>> = {
  phone: 'Телефон',
  email: 'Имейл',
  website: 'Уебсайт',
  linkedin: 'LinkedIn',
  facebook: 'Facebook',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  youtube: 'YouTube',
  whatsapp: 'WhatsApp',
  viber: 'Viber',
  telegram: 'Telegram',
  address: 'Адрес',
  custom: 'Линк',
};

function digits(value: string): string {
  return value.replaceAll(/\D/g, '');
}

function handle(value: string): string {
  return value.trim().replace(/^@/, '').replaceAll(/\s/g, '');
}

/** Приема само `http(s)://` — всяка друга схема е `null`. */
function url(value: string): string | null {
  const trimmed = value.trim();
  return /^https?:\/\/\S+$/i.test(trimmed) ? trimmed : null;
}

/**
 * Има ли вече схема (`x:`) — тогава минава само през `url()`, не се допълва.
 * `demo.bg:8080` е хост с порт, не схема: име с точка и само цифри след `:`
 * (`tel:0888…` няма точка — остава схема и пада).
 */
function hasScheme(value: string): boolean {
  const trimmed = value.trim();
  if (/^[a-z0-9-]+(?:\.[a-z0-9-]+)+:\d+(?:[/?#]|$)/i.test(trimmed)) {
    return false;
  }
  return /^[a-z][a-z0-9+.-]*:/i.test(trimmed);
}

function urlOrHttps(value: string): string | null {
  if (hasScheme(value)) return url(value);
  return url(`https://${value.trim()}`);
}

/** `facebook.com/firma` без схема е линк, не име — с всеки поддомейн (`m.`, `bg-bg.`). */
function startsWithHost(value: string, base: string): boolean {
  const domain = new URL(base).hostname.replace(/^www\./, '');
  const host = value.trim().toLowerCase().split('/')[0] ?? '';
  return (
    value.includes('/') && (host === domain || host.endsWith(`.${domain}`))
  );
}

function urlOrHandle(value: string, base: string): string | null {
  if (hasScheme(value)) return url(value);
  if (startsWithHost(value, base)) return url(`https://${value.trim()}`);
  const name = handle(value);
  return name === '' ? null : `${base}${name}`;
}

function phone(value: string): string | null {
  const trimmed = value.trim();
  const number = (trimmed.startsWith('+') ? '+' : '') + digits(trimmed);
  return digits(trimmed) === '' ? null : `tel:${number}`;
}

// Константа на платформата като `SCAN_TIME_ZONE` — клиентите са в България.
const DEFAULT_COUNTRY_CODE = '359';

/** WhatsApp и Viber искат код на държавата: `0888…` и `00359…` → `359…`. */
function internationalDigits(value: string): string {
  const number = digits(value);
  if (value.trim().startsWith('+')) return number;
  if (number.startsWith('00')) return number.slice(2);
  return number.startsWith('0')
    ? `${DEFAULT_COUNTRY_CODE}${number.slice(1)}`
    : number;
}

function chat(value: string, base: string): string | null {
  const number = internationalDigits(value);
  return number === '' ? null : `${base}${number}`;
}

const BUILDERS: Readonly<
  Record<ProfileLinkType, (value: string) => string | null>
> = {
  phone,
  email: (v) => (v.trim() === '' ? null : `mailto:${v.trim()}`),
  website: urlOrHttps,
  custom: urlOrHttps,
  linkedin: (v) => urlOrHandle(v, 'https://www.linkedin.com/in/'),
  facebook: (v) => urlOrHandle(v, 'https://www.facebook.com/'),
  instagram: (v) => urlOrHandle(v, 'https://www.instagram.com/'),
  tiktok: (v) => urlOrHandle(v, 'https://www.tiktok.com/@'),
  youtube: (v) => urlOrHandle(v, 'https://www.youtube.com/@'),
  whatsapp: (v) => chat(v, 'https://wa.me/'),
  viber: (v) => chat(v, 'viber://chat?number=%2B'),
  telegram: (v) => urlOrHandle(v, 'https://t.me/'),
  address: (v) =>
    v.trim() === ''
      ? null
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(v.trim())}`,
};

export function linkHref(type: ProfileLinkType, value: string): string | null {
  return BUILDERS[type](value);
}
