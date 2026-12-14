import { createHash, randomBytes } from 'node:crypto';

const CROCKFORD_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Loại bỏ I, L, O, U để tránh đọc nhầm

/**
 * Sinh mã license ngẫu nhiên 128-bit theo chuẩn Crockford Base32:
 * CS-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX-X (26 ký tự payload, 130 bit)
 */
export function generateRawLicenseKey(): string {
  let bits = 0n;
  for (const byte of randomBytes(16)) {
    bits = (bits << 8n) | BigInt(byte);
  }
  bits <<= 2n; // 128 bit -> 130 bit = 26 ký tự Base32

  let encoded = '';
  for (let i = 25; i >= 0; i -= 1) {
    encoded += CROCKFORD_ALPHABET[Number((bits >> BigInt(i * 5)) & 31n)];
  }
  const groups = encoded.match(/.{1,5}/g) ?? [encoded];
  return `CS-${groups.join('-')}`;
}

/**
 * Chuẩn hóa mã license trước khi hash/so khớp:
 * viết hoa, bỏ dấu gạch/khoảng trắng, đổi O->0 và I/L->1.
 */
export function normalizeKey(key: string): string {
  return key
    .trim()
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
}

/**
 * Kiểm tra định dạng sơ bộ phía client/server trước khi tra cứu DB.
 * Chấp nhận có hoặc không có tiền tố CS và dấu gạch ngang.
 */
export function isPlausibleLicenseKeyFormat(key: string): boolean {
  const normalized = normalizeKey(key);
  return /^CS[0-9A-HJKMNPQRSTVWXYZ]{26}$/.test(normalized);
}

/**
 * SHA-256 trên khóa đã chuẩn hóa. Key có 128-bit entropy nên không cần pepper.
 */
export function hashLicenseKey(key: string): string {
  return createHash('sha256').update(normalizeKey(key), 'utf8').digest('hex');
}
