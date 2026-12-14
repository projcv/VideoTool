import { generateKeyPairSync, randomBytes, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import { afterEach, describe, expect, it } from 'vitest';
import { ClockGuard } from '../license/clockGuard';
import {
  DeviceKeyStore,
  signDeviceRequestHeaders,
  verifyDeviceRequestSignature,
} from '../license/deviceKey';
import {
  generateRawLicenseKey,
  hashLicenseKey,
  isPlausibleLicenseKeyFormat,
  normalizeKey,
} from '../license/keyFormat';
import {
  LEASE_AUDIENCE,
  LEASE_ISSUER,
  signLeaseJws,
  verifyLeaseJws,
  type LeasePayload,
} from '../license/leaseVerifier';
import { LicenseManager } from '../license/licenseManager';
import { createLocalApiGuard } from '../security/localApiGuard';
import { createRequireLicenseMiddleware, guardAction } from '../security/requireLicense';

const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cs-license-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }
});

function createServerKeypair() {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  return {
    kid: '2026-12',
    publicKeyPem: publicKey.export({ format: 'pem', type: 'spki' }).toString(),
    privateKeyPem: privateKey.export({ format: 'pem', type: 'pkcs8' }).toString(),
  };
}

function makeMockRes() {
  const state: { statusCode: number; body: unknown } = { statusCode: 200, body: null };
  const res = {
    status(code: number) {
      state.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      state.body = payload;
      return this;
    },
  } as unknown as Response;
  return { res, state };
}

describe('Commercial License & Security Core (v2 Spec Section 16)', () => {
  it('generates 128-bit Crockford Base32 keys and normalizes ambiguous characters O/I/L consistently', () => {
    const key = generateRawLicenseKey();
    expect(key).toMatch(/^CS-[0-9A-HJKMNPQRSTVWXYZ]{5}(-[0-9A-HJKMNPQRSTVWXYZ]{5}){4}-[0-9A-HJKMNPQRSTVWXYZ]$/);
    expect(isPlausibleLicenseKeyFormat(key)).toBe(true);

    // O -> 0, I/L -> 1, case-insensitive and dash-insensitive
    const noisy = key.toLowerCase().replace(/-/g, ' ').replace(/0/g, 'o').replace(/1/g, 'l');
    expect(normalizeKey(noisy)).toBe(normalizeKey(key));
    expect(hashLicenseKey(noisy)).toBe(hashLicenseKey(key));
    expect(hashLicenseKey(key)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('verifies valid EdDSA JWS lease and rejects tampered payload, wrong key, wrong device, replay nonce, and outdated app', async () => {
    const serverKeys = createServerKeypair();
    const deviceStoreA = new DeviceKeyStore(createTempDir());
    const deviceStoreB = new DeviceKeyStore(createTempDir());
    const idA = deviceStoreA.getOrCreateIdentity();
    const idB = deviceStoreB.getOrCreateIdentity();

    const nowSec = Math.floor(Date.now() / 1000);
    const nonce = randomBytes(16).toString('hex');
    const payload: LeasePayload = {
      iss: LEASE_ISSUER,
      aud: LEASE_AUDIENCE,
      jti: randomUUID(),
      iat: nowSec,
      exp: nowSec + 72 * 3600,
      lic: randomUUID(),
      dev: idA.deviceId,
      dpk: idA.devicePublicKeyHash,
      plan: 'YEAR',
      feat: ['ai-script', 'tts', 'video-render', 'export-mp4'],
      nonce,
      refreshAfter: nowSec + 12 * 3600,
      minApp: '1.0.0',
    };

    const jws = await signLeaseJws({
      payload,
      privateKeyPem: serverKeys.privateKeyPem,
      kid: serverKeys.kid,
    });

    // 1. Valid lease on Device A
    const valid = await verifyLeaseJws({
      jws,
      publicKeysByKid: { [serverKeys.kid]: serverKeys.publicKeyPem },
      expectedDevicePublicKeyHash: idA.devicePublicKeyHash,
      expectedNonce: nonce,
      currentAppVersion: '1.0.0',
    });
    expect(valid.ok).toBe(true);

    // 2. Copied lease to Device B (different device keypair) -> rejected
    const wrongDevice = await verifyLeaseJws({
      jws,
      publicKeysByKid: { [serverKeys.kid]: serverKeys.publicKeyPem },
      expectedDevicePublicKeyHash: idB.devicePublicKeyHash,
      currentAppVersion: '1.0.0',
    });
    expect(wrongDevice.ok).toBe(false);
    if (!wrongDevice.ok) expect(wrongDevice.code).toBe('DEVICE_KEY_MISMATCH');

    // 3. Replay old response (different nonce) -> rejected
    const replay = await verifyLeaseJws({
      jws,
      publicKeysByKid: { [serverKeys.kid]: serverKeys.publicKeyPem },
      expectedDevicePublicKeyHash: idA.devicePublicKeyHash,
      expectedNonce: 'different-client-nonce',
    });
    expect(replay.ok).toBe(false);
    if (!replay.ok) expect(replay.code).toBe('NONCE_MISMATCH');

    // 4. Tampered JWS payload -> rejected
    const parts = jws.split('.');
    const tamperedPayload = Buffer.from(
      JSON.stringify({ ...payload, plan: 'LIFETIME' }),
      'utf8',
    ).toString('base64url');
    const tampered = `${parts[0]}.${tamperedPayload}.${parts[2]}`;
    const tamperedRes = await verifyLeaseJws({
      jws: tampered,
      publicKeysByKid: { [serverKeys.kid]: serverKeys.publicKeyPem },
      expectedDevicePublicKeyHash: idA.devicePublicKeyHash,
    });
    expect(tamperedRes.ok).toBe(false);

    // 5. Downgrade attack (alg: none) -> rejected
    const fakeNoneHeader = Buffer.from(
      JSON.stringify({ alg: 'none', kid: serverKeys.kid, typ: 'cs-lease+jwt' }),
    ).toString('base64url');
    const fakeNoneJws = `${fakeNoneHeader}.${parts[1]}.`;
    const noneRes = await verifyLeaseJws({
      jws: fakeNoneJws,
      publicKeysByKid: { [serverKeys.kid]: serverKeys.publicKeyPem },
      expectedDevicePublicKeyHash: idA.devicePublicKeyHash,
    });
    expect(noneRes.ok).toBe(false);
    if (!noneRes.ok) expect(noneRes.code).toBe('UNSUPPORTED_ALG');

    // 6. Outdated app version below minApp -> APP_UPDATE_REQUIRED
    const minAppRes = await verifyLeaseJws({
      jws,
      publicKeysByKid: { [serverKeys.kid]: serverKeys.publicKeyPem },
      expectedDevicePublicKeyHash: idA.devicePublicKeyHash,
      currentAppVersion: '0.9.5',
    });
    expect(minAppRes.ok).toBe(false);
    if (!minAppRes.ok) expect(minAppRes.code).toBe('APP_UPDATE_REQUIRED');

    // 7. Expired after 72h offline TTL -> rejected
    const afterExpiry = new Date((nowSec + 73 * 3600) * 1000);
    const expiredRes = await verifyLeaseJws({
      jws,
      publicKeysByKid: { [serverKeys.kid]: serverKeys.publicKeyPem },
      expectedDevicePublicKeyHash: idA.devicePublicKeyHash,
      currentDate: afterExpiry,
    });
    expect(expiredRes.ok).toBe(false);
    if (!expiredRes.ok) expect(expiredRes.code).toBe('INVALID_SIGNATURE_OR_EXPIRED');
  });

  it('signs and verifies Ed25519 device request headers and rejects body tampering or stale timestamps', () => {
    const store = new DeviceKeyStore(createTempDir());
    const identity = store.getOrCreateIdentity();
    const rawBody = JSON.stringify({ action: 'validate' });
    const nowSec = Math.floor(Date.now() / 1000);

    const headers = signDeviceRequestHeaders({
      identity,
      method: 'POST',
      path: '/api/license/validate',
      rawBody,
      timestamp: nowSec,
    });

    const ok = verifyDeviceRequestSignature({
      devicePublicKeyBase64: identity.devicePublicKeyBase64,
      method: 'POST',
      path: '/api/license/validate',
      timestamp: headers['X-Timestamp']!,
      nonce: headers['X-Nonce']!,
      signatureBase64: headers['X-Signature']!,
      rawBody,
      nowUnixSec: nowSec,
    });
    expect(ok.ok).toBe(true);

    const tamperedBody = verifyDeviceRequestSignature({
      devicePublicKeyBase64: identity.devicePublicKeyBase64,
      method: 'POST',
      path: '/api/license/validate',
      timestamp: headers['X-Timestamp']!,
      nonce: headers['X-Nonce']!,
      signatureBase64: headers['X-Signature']!,
      rawBody: JSON.stringify({ action: 'tampered' }),
      nowUnixSec: nowSec,
    });
    expect(tamperedBody.ok).toBe(false);

    const stale = verifyDeviceRequestSignature({
      devicePublicKeyBase64: identity.devicePublicKeyBase64,
      method: 'POST',
      path: '/api/license/validate',
      timestamp: headers['X-Timestamp']!,
      nonce: headers['X-Nonce']!,
      signatureBase64: headers['X-Signature']!,
      rawBody,
      nowUnixSec: nowSec + 600,
    });
    expect(stale.ok).toBe(false);
    expect(stale.reason).toBe('TIMESTAMP_OUT_OF_WINDOW');
  });

  it('detects clock rollback beyond tolerance and clears only after online server sync', () => {
    const dir = createTempDir();
    const guard = new ClockGuard(dir, 300);
    const t0 = 1_800_000_000;
    guard.recordServerTime(t0, t0);
    expect(guard.checkNow(t0 + 60).ok).toBe(true);

    // Roll clock backwards by 1 hour
    const rollback = guard.checkNow(t0 - 3600);
    expect(rollback.ok).toBe(false);
    expect(rollback.rollbackDetected).toBe(true);

    // Persists rollback flag across restarts until server confirms time again
    const restarted = new ClockGuard(dir, 300);
    expect(restarted.checkNow(t0 - 3500).ok).toBe(false);

    restarted.recordServerTime(t0 + 120, t0 + 120);
    expect(restarted.checkNow(t0 + 130).ok).toBe(true);
  });

  it('enforces deny-by-default requireLicense middleware & guardAction including unlisted routes and missing features', async () => {
    const serverKeys = createServerKeypair();
    const manager = new LicenseManager({
      dataDir: createTempDir(),
      enforcement: 'required',
      appVersion: '1.0.0',
      publicKeysByKid: { [serverKeys.kid]: serverKeys.publicKeyPem },
    });
    const middleware = createRequireLicenseMiddleware(manager);

    // 1. Public allowlist passes even without license
    let nextCalled = false;
    await middleware(
      { baseUrl: '/api', path: '/health' } as Request,
      makeMockRes().res,
      (() => {
        nextCalled = true;
      }) as NextFunction,
    );
    expect(nextCalled).toBe(true);

    // 2. Unlisted new route is DENIED by default when unlicensed
    const unlistedRes = makeMockRes();
    let unlistedNext = false;
    await middleware(
      { baseUrl: '/api', path: '/some-brand-new-route' } as Request,
      unlistedRes.res,
      (() => {
        unlistedNext = true;
      }) as NextFunction,
    );
    expect(unlistedNext).toBe(false);
    expect(unlistedRes.state.statusCode).toBe(403);
    expect((unlistedRes.state.body as { code: string }).code).toBe('LICENSE_REQUIRED');

    // 3. Install valid lease with limited features (no 'export-mp4')
    const id = manager.getDeviceIdentity();
    const nowSec = Math.floor(Date.now() / 1000);
    const jws = await signLeaseJws({
      kid: serverKeys.kid,
      privateKeyPem: serverKeys.privateKeyPem,
      payload: {
        iss: LEASE_ISSUER,
        aud: LEASE_AUDIENCE,
        jti: randomUUID(),
        iat: nowSec,
        exp: nowSec + 3600,
        lic: randomUUID(),
        dev: id.deviceId,
        dpk: id.devicePublicKeyHash,
        plan: 'TRIAL',
        feat: ['tts'],
        nonce: 'n-1',
        refreshAfter: nowSec + 1800,
      },
    });
    const installed = await manager.installVerifiedLease(jws, { expectedNonce: 'n-1' });
    expect(installed.ok).toBe(true);

    // Allowed feature ('tts') -> passes
    let ttsNext = false;
    await middleware(
      { baseUrl: '/api', path: '/local-tts/health' } as Request,
      makeMockRes().res,
      (() => {
        ttsNext = true;
      }) as NextFunction,
    );
    expect(ttsNext).toBe(true);

    // Missing feature ('export-mp4') -> 403 FEATURE_NOT_LICENSED
    const exportRes = makeMockRes();
    await middleware(
      { baseUrl: '/api', path: '/projects/p1/export/init' } as Request,
      exportRes.res,
      (() => {}) as NextFunction,
    );
    expect(exportRes.state.statusCode).toBe(403);
    expect((exportRes.state.body as { code: string }).code).toBe('FEATURE_NOT_LICENSED');

    // guardAction enforces same rule for IPC / direct service calls
    const guardedExport = guardAction('export-mp4', () => 'ok', manager);
    await expect(guardedExport()).rejects.toThrow('FEATURE_NOT_LICENSED');
    const guardedTts = guardAction('tts', () => 'tts-ok', manager);
    await expect(guardedTts()).resolves.toBe('tts-ok');
  });

  it('blocks unauthorized local API calls without session token or with foreign Origin/Host', () => {
    const token = 'secret-boot-token-123456';
    const guard = createLocalApiGuard({
      sessionToken: token,
      enforceToken: true,
      enforceOrigin: true,
    });

    // Missing token -> 401
    const noTokenRes = makeMockRes();
    guard(
      { baseUrl: '/api', path: '/projects', headers: { host: '127.0.0.1:3000' }, query: {} } as unknown as Request,
      noTokenRes.res,
      (() => {}) as NextFunction,
    );
    expect(noTokenRes.state.statusCode).toBe(401);

    // Foreign Origin (DNS rebinding / CSRF) -> 403
    const badOriginRes = makeMockRes();
    guard(
      {
        baseUrl: '/api',
        path: '/projects',
        headers: {
          host: '127.0.0.1:3000',
          origin: 'https://evil.example',
          'x-session-token': token,
        },
        query: {},
      } as unknown as Request,
      badOriginRes.res,
      (() => {}) as NextFunction,
    );
    expect(badOriginRes.state.statusCode).toBe(403);

    // Valid loopback Host + Origin + session token -> passes
    let okNext = false;
    guard(
      {
        baseUrl: '/api',
        path: '/projects',
        headers: {
          host: '127.0.0.1:3000',
          origin: 'http://127.0.0.1:3000',
          'x-session-token': token,
        },
        query: {},
      } as unknown as Request,
      makeMockRes().res,
      (() => {
        okNext = true;
      }) as NextFunction,
    );
    expect(okNext).toBe(true);
  });
});
