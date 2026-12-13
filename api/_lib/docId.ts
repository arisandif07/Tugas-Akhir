import crypto from 'crypto';

// 32 karakter tanpa karakter ambigu (0, O, 1, I)
export const DOC_ID_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export const DOC_ID_REGEX = /^DOC-LPQ-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{10}$/;

export function generateDocIdServer(): string {
  const bytes = crypto.randomBytes(10);
  let suffix = '';
  for (let i = 0; i < 10; i++) {
    suffix += DOC_ID_ALPHABET[bytes[i] & 31];
  }
  return `DOC-LPQ-${suffix}`;
}

export function isValidDocId(id: unknown): id is string {
  return typeof id === 'string' && DOC_ID_REGEX.test(id);
}
