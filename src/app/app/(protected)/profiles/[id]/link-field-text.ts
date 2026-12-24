import type { ProfileLinkType } from '@/modules/platform';

interface LinkFieldText {
  /** Как се казва задължителното поле за този вид. */
  readonly value: string;
  readonly valueExample: string;
  readonly labelExample: string;
}

const WRITE_US = 'Пиши ни';

/** Общото „Стойност" объркваше: хората пишеха номера и в надписа. */
export const LINK_FIELD_TEXT: Readonly<Record<ProfileLinkType, LinkFieldText>> =
  {
    phone: {
      value: 'Телефонен номер',
      valueExample: '0888 123 456',
      labelExample: 'Служебен',
    },
    email: {
      value: 'Имейл адрес',
      valueExample: 'ivan@firma.bg',
      labelExample: 'За поръчки',
    },
    website: {
      value: 'Адрес на сайта',
      valueExample: 'www.firma.bg',
      labelExample: 'Нашият магазин',
    },
    linkedin: {
      value: 'LinkedIn профил',
      valueExample: 'linkedin.com/in/ivan',
      labelExample: 'Моят LinkedIn',
    },
    facebook: {
      value: 'Facebook страница',
      valueExample: 'facebook.com/firma',
      labelExample: 'Страницата ни',
    },
    instagram: {
      value: 'Instagram профил',
      valueExample: 'instagram.com/firma',
      labelExample: 'Нашите снимки',
    },
    tiktok: {
      value: 'TikTok профил',
      valueExample: 'tiktok.com/@firma',
      labelExample: 'Нашите видеа',
    },
    youtube: {
      value: 'YouTube канал',
      valueExample: 'youtube.com/@firma',
      labelExample: 'Нашите видеа',
    },
    whatsapp: {
      value: 'WhatsApp номер',
      valueExample: '0888 123 456',
      labelExample: WRITE_US,
    },
    viber: {
      value: 'Viber номер',
      valueExample: '0888 123 456',
      labelExample: WRITE_US,
    },
    telegram: {
      value: 'Telegram профил',
      valueExample: 't.me/firma',
      labelExample: WRITE_US,
    },
    address: {
      value: 'Адрес',
      valueExample: 'гр. София, ул. Витоша 1',
      labelExample: 'Офис',
    },
    custom: {
      value: 'Линк',
      valueExample: 'www.firma.bg/oferta',
      labelExample: 'Нашата оферта',
    },
  };
