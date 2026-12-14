import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ClockGuard } from './clockGuard';
import { DeviceKeyStore, signDeviceRequestHeaders, type SecretProtector } from './deviceKey';
import { computeMachineFingerprint } from './fingerprint';
import { isPlausibleLicenseKeyFormat } from './keyFormat';
import {
  loadLicensePublicKeys,
  verifyLeaseJws,
  type LeasePayload,
  type LeaseVerificationErrorCode,
} from './leaseVerifier';

export type LicenseEnforcementMode = 'off' | 'optional' | 'required';

export type LicenseStateCode =
  | 'DEV_UNRESTRICTED'
  | 'ACTIVE'
  | 'UNACTIVATED'
  | 'EXPIRED'
  | 'CLOCK_ROLLBACK'
  | 'UPDATE_REQUIRED'
  | 'INVALID';

export interface LicenseStatusSnapshot {
  enforcement: LicenseEnforcementMode;
  state: LicenseStateCode;
  licensed: boolean;
  serverConfigured: boolean;
  aiProxyEnabled: boolean;
  appVersion: string;
  deviceId: string;
  deviceLabel: string;
  fingerprintVersion: number;
  deviceHashShort: string;
  plan: string | null;
  features: string[];
  licenseId: string | null;
  leaseExpiresAt: string | null;
  leaseRefreshAfter: string | null;
  licenseExpiresAt: string | null;
  needsRefresh: boolean;
  clockRollbackDetected: boolean;
  lastErrorCode: LeaseVerificationErrorCode | string | null;
  lastMessage: string | null;
  lastSyncedAt: string | null;
}

interface StoredLeaseCache {
  version: 1;
  protected: boolean;
  leaseJws: string;
  lastSyncedAt: string;
}

export interface LicenseManagerOptions {
  dataDir?: string;
  serverUrl?: string;
  enforcement?: LicenseEnforcementMode;
  appVersion?: string;
  publicKeysByKid?: Record<string, string>;
  publicKeysFilePath?: string;
  protector?: SecretProtector;
  fetchImpl?: typeof fetch;
}

function resolveDefaultDataDir(): string {
  const fromEnv = process.env.CARTOON_LICENSE_DATA_DIR?.trim();
  if (fromEnv) return path.resolve(fromEnv);
  return path.resolve(process.cwd(), '.cartoon-studio');
}

function resolveAppVersion(): string {
  const fromEnv = process.env.APP_VERSION?.trim();
  if (fromEnv) return fromEnv;
  try {
    const pkgPath = path.resolve(process.cwd(), 'package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { version?: string };
    if (pkg.version && pkg.version !== '0.0.0') return pkg.version;
  } catch {
    // ignore
  }
  return '1.0.0';
}

function resolveEnforcementMode(serverUrl: string): LicenseEnforcementMode {
  const raw = process.env.LICENSE_ENFORCEMENT?.trim().toLowerCase();
  if (raw === 'off' || raw === 'optional' || raw === 'required') {
    return raw;
  }
  return serverUrl ? 'required' : 'off';
}

const noopProtector: SecretProtector = {
  encrypt: (v) => v,
  decrypt: (v) => v,
};

/**
 * Trung tâm quản lý vòng đời bản quyền phía máy chủ/main process.
 * Renderer (React) chỉ hiển thị snapshot do LicenseManager cung cấp, không bao giờ tự quyết định quyền.
 */
export class LicenseManager {
  private readonly dataDir: string;
  private readonly leaseCachePath: string;
  private readonly serverUrl: string;
  private readonly enforcement: LicenseEnforcementMode;
  private readonly appVersion: string;
  private readonly deviceStore: DeviceKeyStore;
  private readonly clockGuard: ClockGuard;
  private readonly protector: SecretProtector;
  private readonly fetchFn: typeof fetch;
  private publicKeysByKid: Record<string, string>;

  private cachedJws: string | null = null;
  private lastSyncedAt: string | null = null;
  private lastErrorCode: string | null = null;
  private lastMessage: string | null = null;

  constructor(options: LicenseManagerOptions = {}) {
    this.dataDir = options.dataDir ?? resolveDefaultDataDir();
    this.leaseCachePath = path.join(this.dataDir, 'lease-cache.json');
    this.serverUrl = (options.serverUrl ?? process.env.LICENSE_SERVER_URL ?? '').trim().replace(/\/+$/, '');
    this.enforcement = options.enforcement ?? resolveEnforcementMode(this.serverUrl);
    this.appVersion = options.appVersion ?? resolveAppVersion();
    this.protector = options.protector ?? noopProtector;
    this.deviceStore = new DeviceKeyStore(this.dataDir, this.protector);
    this.clockGuard = new ClockGuard(this.dataDir);
    this.fetchFn = options.fetchImpl ?? fetch;
    this.publicKeysByKid =
      options.publicKeysByKid ?? loadLicensePublicKeys(options.publicKeysFilePath);

    this.loadCachedLeaseFromDisk();
  }

  getEnforcementMode(): LicenseEnforcementMode {
    return this.enforcement;
  }

  isAiProxyEnabled(): boolean {
    return Boolean(this.serverUrl) && process.env.LICENSE_AI_PROXY_ENABLED === '1';
  }

  reloadPublicKeys(override?: Record<string, string>): void {
    this.publicKeysByKid = override ?? loadLicensePublicKeys();
  }

  getDeviceIdentity() {
    return this.deviceStore.getOrCreateIdentity();
  }

  getClockGuard(): ClockGuard {
    return this.clockGuard;
  }

  private loadCachedLeaseFromDisk(): void {
    if (!fs.existsSync(this.leaseCachePath)) return;
    try {
      const parsed = JSON.parse(fs.readFileSync(this.leaseCachePath, 'utf8')) as StoredLeaseCache;
      if (typeof parsed.leaseJws === 'string' && parsed.leaseJws.length > 10) {
        this.cachedJws = parsed.protected
          ? this.protector.decrypt(parsed.leaseJws)
          : parsed.leaseJws;
        this.lastSyncedAt = typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : null;
      }
    } catch {
      this.cachedJws = null;
    }
  }

  private saveCachedLeaseToDisk(leaseJws: string): void {
    const nowIso = new Date().toISOString();
    this.cachedJws = leaseJws;
    this.lastSyncedAt = nowIso;
    const isProtected = this.protector !== noopProtector;
    const payload: StoredLeaseCache = {
      version: 1,
      protected: isProtected,
      leaseJws: isProtected ? this.protector.encrypt(leaseJws) : leaseJws,
      lastSyncedAt: nowIso,
    };
    fs.mkdirSync(this.dataDir, { recursive: true });
    const tmp = `${this.leaseCachePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, this.leaseCachePath);
  }

  clearCachedLease(): void {
    this.cachedJws = null;
    try {
      if (fs.existsSync(this.leaseCachePath)) {
        fs.rmSync(this.leaseCachePath, { force: true });
      }
    } catch {
      // ignore
    }
  }

  /**
   * Nạp trực tiếp 1 chuỗi lease JWS (hữu ích cho kiểm thử hoặc đồng bộ ngoại tuyến có kiểm chứng).
   * Luôn đi qua xác minh chữ ký EdDSA + khóa thiết bị trước khi lưu.
   */
  async installVerifiedLease(
    leaseJws: string,
    options?: { expectedNonce?: string; serverUnixSec?: number },
  ): Promise<{ ok: true; payload: LeasePayload } | { ok: false; code: string; message: string }> {
    const identity = this.deviceStore.getOrCreateIdentity();
    const verified = await verifyLeaseJws({
      jws: leaseJws,
      publicKeysByKid: this.publicKeysByKid,
      expectedDevicePublicKeyHash: identity.devicePublicKeyHash,
      expectedNonce: options?.expectedNonce,
      currentAppVersion: this.appVersion,
    });
    if (!verified.ok) {
      this.lastErrorCode = verified.code;
      this.lastMessage = verified.message;
      return { ok: false, code: verified.code, message: verified.message };
    }

    this.clockGuard.recordServerTime(options?.serverUnixSec ?? verified.payload.iat);
    this.saveCachedLeaseToDisk(leaseJws);
    this.lastErrorCode = null;
    this.lastMessage = null;
    return { ok: true, payload: verified.payload };
  }

  /**
   * Xác minh lease hiện đang lưu cục bộ:
   * - Kiểm tra đồng hồ không bị tua ngược (ClockGuard)
   * - Kiểm tra chữ ký EdDSA + kid + dpk + exp + minApp
   */
  async getVerifiedLease(nowDate?: Date): Promise<LeasePayload | null> {
    const nowSec = nowDate ? Math.floor(nowDate.getTime() / 1000) : Math.floor(Date.now() / 1000);
    const clock = this.clockGuard.checkNow(nowSec);
    if (!clock.ok) {
      this.lastErrorCode = 'CLOCK_ROLLBACK';
      this.lastMessage =
        'Phát hiện đồng hồ hệ thống bị điều chỉnh lùi. Vui lòng đồng bộ bản quyền trực tuyến để tiếp tục.';
      return null;
    }

    if (!this.cachedJws) {
      return null;
    }

    const identity = this.deviceStore.getOrCreateIdentity();
    const verified = await verifyLeaseJws({
      jws: this.cachedJws,
      publicKeysByKid: this.publicKeysByKid,
      expectedDevicePublicKeyHash: identity.devicePublicKeyHash,
      currentAppVersion: this.appVersion,
      currentDate: nowDate,
    });

    if (!verified.ok) {
      this.lastErrorCode = verified.code;
      this.lastMessage = verified.message;
      return null;
    }

    this.lastErrorCode = null;
    this.lastMessage = null;
    return verified.payload;
  }

  /** Gọi License Server để kích hoạt mã bản quyền lần đầu trên thiết bị này */
  async activate(rawLicenseKey: string): Promise<LicenseStatusSnapshot> {
    if (!isPlausibleLicenseKeyFormat(rawLicenseKey)) {
      throw new Error('Định dạng mã bản quyền không đúng (ví dụ: CS-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX-X).');
    }
    if (!this.serverUrl) {
      throw new Error('Chưa cấu hình địa chỉ máy chủ bản quyền (LICENSE_SERVER_URL).');
    }

    const identity = this.deviceStore.getOrCreateIdentity();
    const fp = computeMachineFingerprint();
    const nonce = randomBytes(16).toString('hex');

    const bodyObj = {
      licenseKey: rawLicenseKey.trim(),
      deviceId: identity.deviceId,
      deviceHash: fp.deviceHash,
      fingerprintVersion: fp.fingerprintVersion,
      devicePublicKey: identity.devicePublicKeyBase64,
      deviceLabel: fp.deviceLabel || os.hostname(),
      appVersion: this.appVersion,
      nonce,
    };
    const rawBody = JSON.stringify(bodyObj);
    const endpointPath = '/api/license/activate';

    const res = await this.fetchFn(`${this.serverUrl}${endpointPath}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...signDeviceRequestHeaders({
          identity,
          method: 'POST',
          path: endpointPath,
          rawBody,
          nonce,
        }),
      },
      body: rawBody,
    });

    const data = (await res.json().catch(() => ({}))) as {
      lease?: string;
      serverTime?: number;
      code?: string;
      message?: string;
    };

    if (!res.ok || !data.lease) {
      this.lastErrorCode = data.code ?? `HTTP_${res.status}`;
      this.lastMessage = data.message ?? 'Không thể kích hoạt mã bản quyền. Vui lòng kiểm tra lại mã khóa.';
      throw new Error(this.lastMessage);
    }

    const installed = await this.installVerifiedLease(data.lease, {
      expectedNonce: nonce,
      serverUnixSec: typeof data.serverTime === 'number' ? data.serverTime : undefined,
    });
    if (!installed.ok) {
      throw new Error(installed.message);
    }

    return this.getStatusSnapshot();
  }

  /** Đồng bộ / cấp mới lease từ License Server bằng chữ ký thiết bị */
  async validate(mode: 'validate' | 'heartbeat' = 'validate'): Promise<LicenseStatusSnapshot> {
    if (!this.serverUrl) {
      throw new Error('Chưa cấu hình địa chỉ máy chủ bản quyền (LICENSE_SERVER_URL).');
    }

    const identity = this.deviceStore.getOrCreateIdentity();
    const fp = computeMachineFingerprint();
    const nonce = randomBytes(16).toString('hex');
    const endpointPath = mode === 'heartbeat' ? '/api/license/heartbeat' : '/api/license/validate';

    const bodyObj = {
      deviceId: identity.deviceId,
      deviceHash: fp.deviceHash,
      fingerprintVersion: fp.fingerprintVersion,
      appVersion: this.appVersion,
      nonce,
      currentLease: this.cachedJws ?? undefined,
    };
    const rawBody = JSON.stringify(bodyObj);

    const res = await this.fetchFn(`${this.serverUrl}${endpointPath}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(this.cachedJws ? { Authorization: `Bearer ${this.cachedJws}` } : {}),
        ...signDeviceRequestHeaders({
          identity,
          method: 'POST',
          path: endpointPath,
          rawBody,
          nonce,
        }),
      },
      body: rawBody,
    });

    const data = (await res.json().catch(() => ({}))) as {
      lease?: string;
      serverTime?: number;
      code?: string;
      message?: string;
    };

    if (res.status === 401 || res.status === 403) {
      // Nếu server xác nhận key bị thu hồi / tạm khóa / hết hạn -> xóa cache ngay lập tức
      this.clearCachedLease();
      this.lastErrorCode = data.code ?? 'LICENSE_REVOKED_OR_INVALID';
      this.lastMessage = data.message ?? 'Bản quyền không còn hiệu lực trên thiết bị này.';
      throw new Error(this.lastMessage);
    }

    if (!res.ok || !data.lease) {
      throw new Error(data.message ?? `Đồng bộ bản quyền thất bại (HTTP ${res.status}).`);
    }

    const installed = await this.installVerifiedLease(data.lease, {
      expectedNonce: nonce,
      serverUnixSec: typeof data.serverTime === 'number' ? data.serverTime : undefined,
    });
    if (!installed.ok) {
      throw new Error(installed.message);
    }

    return this.getStatusSnapshot();
  }

  /** Hủy kích hoạt thiết bị hiện tại để giải phóng lượt dùng sang máy khác */
  async deactivate(): Promise<LicenseStatusSnapshot> {
    const identity = this.deviceStore.getOrCreateIdentity();
    const fp = computeMachineFingerprint();

    if (this.serverUrl && this.cachedJws) {
      const endpointPath = '/api/license/deactivate';
      const rawBody = JSON.stringify({
        deviceId: identity.deviceId,
        deviceHash: fp.deviceHash,
      });

      const res = await this.fetchFn(`${this.serverUrl}${endpointPath}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.cachedJws}`,
          ...signDeviceRequestHeaders({
            identity,
            method: 'POST',
            path: endpointPath,
            rawBody,
          }),
        },
        body: rawBody,
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(data.message ?? `Hủy kích hoạt thiết bị thất bại (HTTP ${res.status}).`);
      }
    }

    this.clearCachedLease();
    this.lastErrorCode = null;
    this.lastMessage = 'Đã hủy kích hoạt bản quyền trên thiết bị này.';
    return this.getStatusSnapshot();
  }

  /** Gửi yêu cầu AI đi qua License Server Proxy kèm lease + chữ ký thiết bị Ed25519 */
  async callAiProxy<TResponse>(endpointPath: string, payload: unknown, signal?: AbortSignal): Promise<TResponse> {
    if (!this.serverUrl) {
      throw new Error('Chưa cấu hình LICENSE_SERVER_URL để dùng AI Proxy.');
    }
    const lease = await this.getVerifiedLease();
    if (!lease || !this.cachedJws) {
      throw new Error('Cần bản quyền hợp lệ để sử dụng tính năng AI qua máy chủ.');
    }

    const identity = this.deviceStore.getOrCreateIdentity();
    const rawBody = JSON.stringify(payload);
    const res = await this.fetchFn(`${this.serverUrl}${endpointPath}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.cachedJws}`,
        ...signDeviceRequestHeaders({
          identity,
          method: 'POST',
          path: endpointPath,
          rawBody,
        }),
      },
      body: rawBody,
      signal,
    });

    const data = (await res.json().catch(() => ({}))) as TResponse & { message?: string; code?: string };
    if (res.status === 401 || res.status === 403) {
      this.clearCachedLease();
      throw new Error(data.message ?? 'Bản quyền đã bị thu hồi hoặc hết hạn.');
    }
    if (!res.ok) {
      throw new Error(data.message ?? `Lỗi AI Proxy (HTTP ${res.status}).`);
    }
    return data;
  }

  async getStatusSnapshot(nowDate?: Date): Promise<LicenseStatusSnapshot> {
    const identity = this.deviceStore.getOrCreateIdentity();
    const fp = computeMachineFingerprint();
    const lease = await this.getVerifiedLease(nowDate);
    const clockState = this.clockGuard.getSnapshot();
    const nowSec = nowDate ? Math.floor(nowDate.getTime() / 1000) : Math.floor(Date.now() / 1000);

    let state: LicenseStateCode;
    if (lease) {
      state = 'ACTIVE';
    } else if (this.enforcement === 'off') {
      state = 'DEV_UNRESTRICTED';
    } else if (clockState.rollbackDetected) {
      state = 'CLOCK_ROLLBACK';
    } else if (this.lastErrorCode === 'APP_UPDATE_REQUIRED') {
      state = 'UPDATE_REQUIRED';
    } else if (this.lastErrorCode === 'INVALID_SIGNATURE_OR_EXPIRED' && this.cachedJws) {
      state = 'EXPIRED';
    } else if (!this.cachedJws) {
      state = 'UNACTIVATED';
    } else {
      state = 'INVALID';
    }

    return {
      enforcement: this.enforcement,
      state,
      licensed: Boolean(lease) || this.enforcement === 'off',
      serverConfigured: Boolean(this.serverUrl),
      aiProxyEnabled: this.isAiProxyEnabled(),
      appVersion: this.appVersion,
      deviceId: identity.deviceId,
      deviceLabel: fp.deviceLabel,
      fingerprintVersion: fp.fingerprintVersion,
      deviceHashShort: fp.deviceHash.slice(0, 12),
      plan: lease?.plan ?? null,
      features: lease?.feat ?? (this.enforcement === 'off' ? ['ai-script', 'tts', 'video-render', 'export-mp4'] : []),
      licenseId: lease?.lic ?? null,
      leaseExpiresAt: lease ? new Date(lease.exp * 1000).toISOString() : null,
      leaseRefreshAfter: lease ? new Date(lease.refreshAfter * 1000).toISOString() : null,
      licenseExpiresAt: lease?.licenseExpiresAt ?? null,
      needsRefresh: Boolean(lease && nowSec >= lease.refreshAfter),
      clockRollbackDetected: clockState.rollbackDetected,
      lastErrorCode: this.lastErrorCode,
      lastMessage: this.lastMessage,
      lastSyncedAt: this.lastSyncedAt,
    };
  }
}

export const licenseManager = new LicenseManager();
