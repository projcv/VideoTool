import {
  createHash,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  randomBytes,
  randomUUID,
  sign as cryptoSign,
  verify as cryptoVerify,
} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface DeviceIdentity {
  deviceId: string;
  /** Ed25519 SPKI DER mã hóa base64 (gửi lên License Server khi kích hoạt) */
  devicePublicKeyBase64: string;
  /** SHA-256 hex của devicePublicKeyBase64, khớp claim `dpk` trong lease JWS */
  devicePublicKeyHash: string;
  privateKeyPem: string;
  createdAt: string;
}

export interface SecretProtector {
  encrypt(plainText: string): string;
  decrypt(cipherText: string): string;
}

/**
 * Bộ bảo vệ mặc định cho môi trường Node.js thuần.
 * Khi bọc vỏ Electron, truyền adapter sử dụng `safeStorage.encryptString` / `safeStorage.decryptString` (Windows DPAPI).
 */
const noopProtector: SecretProtector = {
  encrypt: (plain) => plain,
  decrypt: (stored) => stored,
};

export function hashDevicePublicKey(devicePublicKeyBase64: string): string {
  return createHash('sha256').update(devicePublicKeyBase64.trim(), 'utf8').digest('hex');
}

export function buildSignedRequestCanonicalString(params: {
  method: string;
  path: string;
  timestamp: string;
  nonce: string;
  rawBody: string | Buffer;
}): string {
  const bodyHash = createHash('sha256').update(params.rawBody).digest('hex');
  return `${params.method.toUpperCase()}\n${params.path}\n${params.timestamp}\n${params.nonce}\n${bodyHash}`;
}

/**
 * Ký request gửi lên License Server bằng private key thiết bị Ed25519:
 * X-Device-Id, X-Timestamp, X-Nonce, X-Signature
 */
export function signDeviceRequestHeaders(params: {
  identity: DeviceIdentity;
  method: string;
  path: string;
  rawBody: string | Buffer;
  timestamp?: number;
  nonce?: string;
}): Record<string, string> {
  const timestamp = String(params.timestamp ?? Math.floor(Date.now() / 1000));
  const nonce = params.nonce ?? randomBytes(16).toString('hex');
  const canonical = buildSignedRequestCanonicalString({
    method: params.method,
    path: params.path,
    timestamp,
    nonce,
    rawBody: params.rawBody,
  });

  const privateKey = createPrivateKey(params.identity.privateKeyPem);
  const signature = cryptoSign(null, Buffer.from(canonical, 'utf8'), privateKey).toString('base64');

  return {
    'X-Device-Id': params.identity.deviceId,
    'X-Timestamp': timestamp,
    'X-Nonce': nonce,
    'X-Signature': signature,
  };
}

/**
 * Xác minh chữ ký Ed25519 của thiết bị trên request HTTP (dùng chung cho kiểm thử & server).
 */
export function verifyDeviceRequestSignature(params: {
  devicePublicKeyBase64: string;
  method: string;
  path: string;
  timestamp: string;
  nonce: string;
  signatureBase64: string;
  rawBody: string | Buffer;
  maxClockSkewSec?: number;
  nowUnixSec?: number;
}): { ok: boolean; reason?: string } {
  const tsNum = Number(params.timestamp);
  if (!Number.isFinite(tsNum) || tsNum <= 0) {
    return { ok: false, reason: 'INVALID_TIMESTAMP' };
  }
  const nowSec = params.nowUnixSec ?? Math.floor(Date.now() / 1000);
  const maxSkew = params.maxClockSkewSec ?? 300;
  if (Math.abs(nowSec - tsNum) > maxSkew) {
    return { ok: false, reason: 'TIMESTAMP_OUT_OF_WINDOW' };
  }
  if (!params.nonce || params.nonce.length < 8) {
    return { ok: false, reason: 'INVALID_NONCE' };
  }

  try {
    const spkiDer = Buffer.from(params.devicePublicKeyBase64, 'base64');
    const pubKey = createPublicKey({ key: spkiDer, format: 'der', type: 'spki' });
    const canonical = buildSignedRequestCanonicalString({
      method: params.method,
      path: params.path,
      timestamp: params.timestamp,
      nonce: params.nonce,
      rawBody: params.rawBody,
    });
    const sigBuf = Buffer.from(params.signatureBase64, 'base64');
    const verified = cryptoVerify(null, Buffer.from(canonical, 'utf8'), pubKey, sigBuf);
    return verified ? { ok: true } : { ok: false, reason: 'SIGNATURE_MISMATCH' };
  } catch {
    return { ok: false, reason: 'MALFORMED_KEY_OR_SIGNATURE' };
  }
}

interface StoredDeviceKeyFile {
  version: 1;
  protected: boolean;
  deviceId: string;
  devicePublicKeyBase64: string;
  privateKeyData: string;
  createdAt: string;
}

/**
 * Quản lý vòng đời keypair thiết bị Ed25519 bền vững trên máy khách.
 */
export class DeviceKeyStore {
  private readonly filePath: string;
  private readonly protector: SecretProtector;
  private cached: DeviceIdentity | null = null;

  constructor(dataDir: string, protector: SecretProtector = noopProtector) {
    this.filePath = path.join(dataDir, 'device-key.json');
    this.protector = protector;
  }

  getOrCreateIdentity(): DeviceIdentity {
    if (this.cached) return this.cached;

    if (fs.existsSync(this.filePath)) {
      try {
        const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf8')) as StoredDeviceKeyFile;
        if (raw.deviceId && raw.devicePublicKeyBase64 && raw.privateKeyData) {
          const privateKeyPem = raw.protected
            ? this.protector.decrypt(raw.privateKeyData)
            : raw.privateKeyData;
          // Kiểm chứng nhanh private key hợp lệ
          createPrivateKey(privateKeyPem);
          this.cached = {
            deviceId: raw.deviceId,
            devicePublicKeyBase64: raw.devicePublicKeyBase64,
            devicePublicKeyHash: hashDevicePublicKey(raw.devicePublicKeyBase64),
            privateKeyPem,
            createdAt: raw.createdAt || new Date().toISOString(),
          };
          return this.cached;
        }
      } catch {
        // Nếu tệp khóa bị hỏng, sinh mới một cặp khóa sạch
      }
    }

    const { publicKey, privateKey } = generateKeyPairSync('ed25519');
    const spkiDer = publicKey.export({ format: 'der', type: 'spki' });
    const devicePublicKeyBase64 = Buffer.from(spkiDer).toString('base64');
    const privateKeyPem = privateKey.export({ format: 'pem', type: 'pkcs8' }).toString();
    const deviceId = randomUUID();
    const createdAt = new Date().toISOString();

    const isProtected = this.protector !== noopProtector;
    const payload: StoredDeviceKeyFile = {
      version: 1,
      protected: isProtected,
      deviceId,
      devicePublicKeyBase64,
      privateKeyData: isProtected ? this.protector.encrypt(privateKeyPem) : privateKeyPem,
      createdAt,
    };

    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const tmp = `${this.filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, this.filePath);

    this.cached = {
      deviceId,
      devicePublicKeyBase64,
      devicePublicKeyHash: hashDevicePublicKey(devicePublicKeyBase64),
      privateKeyPem,
      createdAt,
    };
    return this.cached;
  }
}
