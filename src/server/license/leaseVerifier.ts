import fs from 'node:fs';
import path from 'node:path';
import { CompactSign, decodeProtectedHeader, importPKCS8, importSPKI, jwtVerify } from 'jose';

export const LEASE_ISSUER = 'cartoon-studio-license';
export const LEASE_AUDIENCE = 'cartoon-studio';
export const LEASE_TYP = 'cs-lease+jwt';

export type LicensePlan = 'TRIAL' | 'WEEK' | 'MONTH' | 'YEAR' | 'LIFETIME';

export interface PublicKeyEntry {
  kid: string;
  publicKeyPem: string;
}

export interface LeasePayload {
  iss: string;
  aud: string;
  jti: string;
  iat: number;
  exp: number;
  lic: string;
  dev: string;
  dpk: string;
  plan: LicensePlan;
  feat: string[];
  nonce: string;
  refreshAfter: number;
  minApp?: string;
  licenseExpiresAt?: string | null;
}

export type LeaseVerificationErrorCode =
  | 'MALFORMED_TOKEN'
  | 'UNSUPPORTED_ALG'
  | 'UNKNOWN_KID'
  | 'INVALID_TYP'
  | 'INVALID_SIGNATURE_OR_EXPIRED'
  | 'DEVICE_KEY_MISMATCH'
  | 'NONCE_MISMATCH'
  | 'APP_UPDATE_REQUIRED'
  | 'INVALID_CLAIMS';

export type LeaseVerificationResult =
  | { ok: true; kid: string; payload: LeasePayload }
  | { ok: false; code: LeaseVerificationErrorCode; message: string };

/** So sánh 2 chuỗi semver đơn giản (major.minor.patch). Trả về -1, 0, hoặc 1. */
export function compareSemver(a: string, b: string): number {
  const parse = (v: string) =>
    v
      .trim()
      .replace(/^v/i, '')
      .split('-')[0]!
      .split('.')
      .map((n) => Number.parseInt(n, 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i += 1) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va < vb) return -1;
    if (va > vb) return 1;
  }
  return 0;
}

/** Đọc danh sách public key Ed25519 (theo kid) từ biến môi trường hoặc resources/license-public-keys.json */
export function loadLicensePublicKeys(customFilePath?: string): Record<string, string> {
  const map: Record<string, string> = {};

  const ingest = (raw: unknown) => {
    const list: unknown[] = Array.isArray(raw)
      ? raw
      : raw && typeof raw === 'object' && Array.isArray((raw as { keys?: unknown[] }).keys)
        ? (raw as { keys: unknown[] }).keys
        : [];
    for (const item of list) {
      if (
        item &&
        typeof item === 'object' &&
        typeof (item as PublicKeyEntry).kid === 'string' &&
        typeof (item as PublicKeyEntry).publicKeyPem === 'string'
      ) {
        const kid = (item as PublicKeyEntry).kid.trim();
        const pem = (item as PublicKeyEntry).publicKeyPem.trim();
        if (kid && pem) {
          map[kid] = pem;
        }
      }
    }
  };

  const filePath =
    customFilePath || path.resolve(process.cwd(), 'resources', 'license-public-keys.json');
  if (fs.existsSync(filePath)) {
    try {
      ingest(JSON.parse(fs.readFileSync(filePath, 'utf8')));
    } catch {
      // Bỏ qua tệp cấu hình rỗng/hỏng để tránh crash startup
    }
  }

  const fromEnv = process.env.LICENSE_PUBLIC_KEYS_JSON?.trim();
  if (fromEnv) {
    try {
      ingest(JSON.parse(fromEnv));
    } catch {
      // Bỏ qua JSON env không hợp lệ
    }
  }

  return map;
}

/** Ký Lease dạng Compact JWS (EdDSA) — dùng cho License Server và kiểm thử tự động */
export async function signLeaseJws(params: {
  payload: LeasePayload;
  privateKeyPem: string;
  kid: string;
}): Promise<string> {
  const key = await importPKCS8(params.privateKeyPem, 'EdDSA');
  return new CompactSign(new TextEncoder().encode(JSON.stringify(params.payload)))
    .setProtectedHeader({
      alg: 'EdDSA',
      kid: params.kid,
      typ: LEASE_TYP,
    })
    .sign(key);
}

/**
 * Xác minh Lease JWS phía client/main process:
 * - Ghim cứng thuật toán EdDSA (chống alg:none / HS256 downgrade)
 * - Kiểm tra header typ & kid từ kho public key nhúng
 * - Xác minh chữ ký Ed25519, iss, aud, exp với clockTolerance ±5 phút
 * - Kiểm tra gắn thiết bị (dpk), nonce chống replay, và phiên bản ứng dụng tối thiểu (minApp)
 */
export async function verifyLeaseJws(params: {
  jws: string;
  publicKeysByKid: Record<string, string>;
  expectedDevicePublicKeyHash: string;
  expectedNonce?: string;
  currentAppVersion?: string;
  clockToleranceSec?: number;
  currentDate?: Date;
}): Promise<LeaseVerificationResult> {
  let header: ReturnType<typeof decodeProtectedHeader>;
  try {
    header = decodeProtectedHeader(params.jws);
  } catch {
    return { ok: false, code: 'MALFORMED_TOKEN', message: 'Chuỗi lease JWS không hợp lệ.' };
  }

  if (header.alg !== 'EdDSA') {
    return { ok: false, code: 'UNSUPPORTED_ALG', message: 'Thuật toán chữ ký lease không được phép.' };
  }
  if (header.typ !== LEASE_TYP) {
    return { ok: false, code: 'INVALID_TYP', message: 'Loại token lease không hợp lệ.' };
  }
  const kid = typeof header.kid === 'string' ? header.kid : '';
  const publicKeyPem = kid ? params.publicKeysByKid[kid] : undefined;
  if (!kid || !publicKeyPem) {
    return {
      ok: false,
      code: 'UNKNOWN_KID',
      message: 'Không tìm thấy khóa công khai tương ứng để xác minh bản quyền.',
    };
  }

  let verifiedPayload: Record<string, unknown>;
  try {
    const pubKey = await importSPKI(publicKeyPem, 'EdDSA');
    const result = await jwtVerify(params.jws, pubKey, {
      issuer: LEASE_ISSUER,
      audience: LEASE_AUDIENCE,
      algorithms: ['EdDSA'],
      clockTolerance: params.clockToleranceSec ?? 300,
      currentDate: params.currentDate,
    });
    verifiedPayload = result.payload as Record<string, unknown>;
  } catch {
    return {
      ok: false,
      code: 'INVALID_SIGNATURE_OR_EXPIRED',
      message: 'Chữ ký lease không hợp lệ hoặc phiên bản quyền ngoại tuyến đã hết hạn.',
    };
  }

  const lic = typeof verifiedPayload.lic === 'string' ? verifiedPayload.lic : '';
  const dev = typeof verifiedPayload.dev === 'string' ? verifiedPayload.dev : '';
  const dpk = typeof verifiedPayload.dpk === 'string' ? verifiedPayload.dpk : '';
  const plan = typeof verifiedPayload.plan === 'string' ? (verifiedPayload.plan as LicensePlan) : null;
  const feat = Array.isArray(verifiedPayload.feat)
    ? verifiedPayload.feat.filter((f): f is string => typeof f === 'string')
    : null;
  const nonce = typeof verifiedPayload.nonce === 'string' ? verifiedPayload.nonce : '';
  const iat = typeof verifiedPayload.iat === 'number' ? verifiedPayload.iat : 0;
  const exp = typeof verifiedPayload.exp === 'number' ? verifiedPayload.exp : 0;
  const jti = typeof verifiedPayload.jti === 'string' ? verifiedPayload.jti : '';
  const refreshAfter =
    typeof verifiedPayload.refreshAfter === 'number' ? verifiedPayload.refreshAfter : iat;
  const minApp = typeof verifiedPayload.minApp === 'string' ? verifiedPayload.minApp : undefined;
  const licenseExpiresAt =
    typeof verifiedPayload.licenseExpiresAt === 'string' || verifiedPayload.licenseExpiresAt === null
      ? (verifiedPayload.licenseExpiresAt as string | null)
      : undefined;

  if (!lic || !dev || !dpk || !plan || !feat || !iat || !exp || !jti) {
    return {
      ok: false,
      code: 'INVALID_CLAIMS',
      message: 'Dữ liệu chứng chỉ bản quyền bị thiếu trường bắt buộc.',
    };
  }

  if (dpk !== params.expectedDevicePublicKeyHash) {
    return {
      ok: false,
      code: 'DEVICE_KEY_MISMATCH',
      message: 'Bản quyền này gắn với thiết bị khác và không thể sử dụng trên máy hiện tại.',
    };
  }

  if (params.expectedNonce && nonce !== params.expectedNonce) {
    return {
      ok: false,
      code: 'NONCE_MISMATCH',
      message: 'Phản hồi kích hoạt không khớp mã phiên (chống phát lại).',
    };
  }

  if (minApp && params.currentAppVersion && compareSemver(params.currentAppVersion, minApp) < 0) {
    return {
      ok: false,
      code: 'APP_UPDATE_REQUIRED',
      message: `Phiên bản ứng dụng hiện tại (${params.currentAppVersion}) thấp hơn mức yêu cầu (${minApp}). Vui lòng cập nhật.`,
    };
  }

  return {
    ok: true,
    kid,
    payload: {
      iss: LEASE_ISSUER,
      aud: LEASE_AUDIENCE,
      jti,
      iat,
      exp,
      lic,
      dev,
      dpk,
      plan,
      feat,
      nonce,
      refreshAfter,
      minApp,
      licenseExpiresAt,
    },
  };
}
