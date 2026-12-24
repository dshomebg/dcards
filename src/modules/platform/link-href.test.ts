import { describe, expect, it } from 'vitest';

import { LINK_LABELS, linkHref } from './link-href';
import { PROFILE_LINK_TYPES } from './profile.schema';

describe('linkHref — one case per type', () => {
  it.each([
    ['phone', '+359 (88) 123-4567', 'tel:+359881234567'],
    ['email', 'ivan@demo.bg', 'mailto:ivan@demo.bg'],
    ['website', 'demo.bg', 'https://demo.bg'],
    ['website', 'demo.bg:8080', 'https://demo.bg:8080'],
    ['custom', 'demo.bg:8080/shop?a=1', 'https://demo.bg:8080/shop?a=1'],
    ['custom', 'https://example.com/a?b=1', 'https://example.com/a?b=1'],
    ['linkedin', '@ivan-petrov', 'https://www.linkedin.com/in/ivan-petrov'],
    [
      'linkedin',
      'https://www.linkedin.com/in/ivan',
      'https://www.linkedin.com/in/ivan',
    ],
    ['facebook', 'ivan.petrov', 'https://www.facebook.com/ivan.petrov'],
    ['instagram', '@ivan', 'https://www.instagram.com/ivan'],
    ['tiktok', '@ivan', 'https://www.tiktok.com/@ivan'],
    ['youtube', 'ivan', 'https://www.youtube.com/@ivan'],
    ['youtube', 'https://youtu.be/abc', 'https://youtu.be/abc'],
    ['whatsapp', '+359 88 123 4567', 'https://wa.me/359881234567'],
    ['viber', '+359881234567', 'viber://chat?number=%2B359881234567'],
    ['telegram', '@ivan', 'https://t.me/ivan'],
    [
      'address',
      'бул. Витоша 1, София',
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('бул. Витоша 1, София')}`,
    ],
  ] as const)('%s: %s → %s', (type, value, expected) => {
    expect(linkHref(type, value)).toBe(expected);
  });
});

describe('linkHref — social link without a scheme', () => {
  it.each([
    ['facebook', 'facebook.com/firma', 'https://facebook.com/firma'],
    ['facebook', ' m.Facebook.com/firma ', 'https://m.Facebook.com/firma'],
    ['linkedin', 'linkedin.com/in/ivan', 'https://linkedin.com/in/ivan'],
    ['tiktok', 'tiktok.com/@firma', 'https://tiktok.com/@firma'],
    ['telegram', 't.me/firma', 'https://t.me/firma'],
    // Чужд домейн с прилика не е „нашият" — остава име, както досега.
    [
      'facebook',
      'notfacebook.com/x',
      'https://www.facebook.com/notfacebook.com/x',
    ],
  ] as const)('%s: %s', (type, value, href) => {
    expect(linkHref(type, value)).toBe(href);
  });
});

describe('linkHref — chat numbers get a country code', () => {
  it.each([
    '0888 123 456',
    '+359 888 123 456',
    '00359 888 123 456',
    '359888123456',
  ])('%s', (value) => {
    expect(linkHref('whatsapp', value)).toBe('https://wa.me/359888123456');
    expect(linkHref('viber', value)).toBe(
      'viber://chat?number=%2B359888123456',
    );
  });

  it('keeps a foreign number and leaves the plain phone as typed', () => {
    expect(linkHref('whatsapp', '+49 151 234')).toBe('https://wa.me/49151234');
    expect(linkHref('phone', '0888 123 456')).toBe('tel:0888123456');
  });
});

describe('linkHref — unsafe schemes', () => {
  it.each(['website', 'custom', 'linkedin', 'facebook', 'youtube'] as const)(
    '%s refuses javascript: and data:',
    (type) => {
      expect(linkHref(type, 'javascript:alert(1)')).toBeNull();
      expect(linkHref(type, 'tel:0888123456')).toBeNull();
      expect(linkHref(type, 'data:text/html,hi')).toBeNull();
    },
  );

  it('returns null for empty values', () => {
    expect(linkHref('phone', 'abc')).toBeNull();
    expect(linkHref('whatsapp', '')).toBeNull();
    expect(linkHref('telegram', '@')).toBeNull();
  });
});

describe('LINK_LABELS', () => {
  it('has a Bulgarian label for every type', () => {
    for (const type of PROFILE_LINK_TYPES) {
      expect(LINK_LABELS[type].length).toBeGreaterThan(0);
    }
    expect(LINK_LABELS.phone).toBe('Телефон');
    expect(LINK_LABELS.custom).toBe('Линк');
  });
});
