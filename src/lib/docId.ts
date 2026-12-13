export const DOC_ID_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export const DOC_ID_REGEX = /^DOC-LPQ-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{10}$/;

export function generateDocId(): string {
  const bytes = new Uint8Array(10);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    throw new Error('Web Crypto API tidak tersedia untuk membuat ID dokumen kriptografis.');
  }
  let suffix = '';
  for (let i = 0; i < 10; i++) {
    suffix += DOC_ID_ALPHABET[bytes[i] & 31];
  }
  return `DOC-LPQ-${suffix}`;
}

export function isValidDocId(id: string): boolean {
  return DOC_ID_REGEX.test(id.trim());
}
