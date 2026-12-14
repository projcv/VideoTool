import { createHash, createPublicKey, randomBytes, randomUUID, verify as cryptoVerify } from 'node:crypto';
import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import { CompactSign, importPKCS8 } from 'jose';
import { Pool } from 'pg';
import { z } from 'zod';

/**
 * Cartoon Studio License Server (Standalone Reference Implementation)
 * - Khóa dòng license bằng SELECT ... FOR UPDATE khi kích hoạt
 * - Cấp Lease dạng JWS (EdDSA) gắn device_public_key (dpk) + nonce
 * - Xác minh chữ ký Ed25519 thiết bị + chống replay nonce (TTL 10 phút)
 * - Trả lỗi đồng nhất cho key không tồn tại / sai / thu hồi / tạm khóa / xóa mềm
 * - Hỗ trợ Admin API (tách cổng/token, audit append-only) & AI Proxy có quota/ngày
 */

const PORT = Number(process.env.PORT ?? 4100);
const LEASE_TTL_HOURS = Number(process.env.LEASE_TTL_HOURS ?? 72);
const LEASE_REFRESH_HOURS = Number(process.env.LEASE_REFRESH_HOURS ?? 12);
const MIN_APP_VERSION = process.env.MIN_APP_VERSION?.trim() || '1.0.0';
const SIGNING_KID = process.env.LICENSE_SIGNING_KID?.trim() || '2026-12';
const SIGNING_PRIVATE_KEY_PEM = process.env.LICENSE_SIGNING_PRIVATE_KEY_PEM?.replace(/\\n/g, '\n') ?? '';
const ADMIN_API_TOKEN = process.env.ADMIN_API_TOKEN?.trim() || '';
const UNIFORM_LICENSE_ERROR = {
  code: 'LICENSE_INVALID',
  message: 'Mã bản quyền không hợp lệ hoặc không thể sử dụng trên thiết bị này.',
};

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

function generateRawLicenseKey(): string {
  let bits = 0n;
  for (const b of randomBytes(16)) bits = (bits << 8n) | BigInt(b);
  bits <<= 2n;
  let out = '';
  for (let i = 25; i >= 0; i -= 1) {
    out += ALPHABET[Number((bits >> BigInt(i * 5)) & 31n)];
  }
  return `CS-${out.match(/.{1,5}/g)!.join('-')}`;
}

function normalizeKey(key: string): string {
  return key
    .trim()
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
}

function hashLicenseKey(key: string): string {
  return createHash('sha256').update(normalizeKey(key), 'utf8').digest('hex');
}

function sha256Hex(value: string | Buffer): string {
  return createHash('sha256').update(value).digest('hex');
}

// Bộ nhớ chống replay nonce 10 phút (trong production nhiều node, thay bằng Redis SET NX EX 600)
const usedNonces = new Map<string, number>();
function consumeNonceOnce(nonceKey: string, ttlMs = 10 * 60 * 1000): boolean {
  const now = Date.now();
  if (usedNonces.size > 50_000) {
    for (const [k, exp] of usedNonces.entries()) {
      if (exp <= now) usedNonces.delete(k);
    }
  }
  const existing = usedNonces.get(nonceKey);
  if (existing && existing > now) return false;
  usedNonces.set(nonceKey, now + ttlMs);
  return true;
}

// Rate limiter đơn giản theo IP (trong production dùng Redis rate-limiter sau Reverse Proxy/Cloudflare)
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxPerMinute: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = `${req.ip}:${req.path}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      rateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
      next();
      return;
    }
    bucket.count += 1;
    if (bucket.count > maxPerMinute) {
      res.status(429).json({ code: 'RATE_LIMITED', message: 'Quá nhiều yêu cầu, vui lòng thử lại sau.' });
      return;
    }
    next();
  };
}

async function signLease(params: {
  licenseId: string;
  deviceId: string;
  devicePublicKeyBase64: string;
  plan: string;
  features: string[];
  nonce: string;
  licenseExpiresAt: Date | null;
}): Promise<{ lease: string; serverTime: number }> {
  if (!SIGNING_PRIVATE_KEY_PEM) {
    throw new Error('Thiếu biến môi trường LICENSE_SIGNING_PRIVATE_KEY_PEM.');
  }
  const nowSec = Math.floor(Date.now() / 1000);
  const rawExp = nowSec + LEASE_TTL_HOURS * 3600;
  const licenseExpSec = params.licenseExpiresAt
    ? Math.floor(params.licenseExpiresAt.getTime() / 1000)
    : null;
  // Lease expiresAt không bao giờ vượt quá hạn của chính license
  const exp = licenseExpSec ? Math.min(rawExp, licenseExpSec) : rawExp;
  const refreshAfter = Math.min(exp, nowSec + LEASE_REFRESH_HOURS * 3600);

  const payload = {
    iss: 'cartoon-studio-license',
    aud: 'cartoon-studio',
    jti: randomUUID(),
    iat: nowSec,
    exp,
    lic: params.licenseId,
    dev: params.deviceId,
    dpk: sha256Hex(params.devicePublicKeyBase64.trim()),
    plan: params.plan,
    feat: params.features,
    nonce: params.nonce,
    refreshAfter,
    minApp: MIN_APP_VERSION,
    licenseExpiresAt: params.licenseExpiresAt ? params.licenseExpiresAt.toISOString() : null,
  };

  const privateKey = await importPKCS8(SIGNING_PRIVATE_KEY_PEM, 'EdDSA');
  const lease = await new CompactSign(new TextEncoder().encode(JSON.stringify(payload)))
    .setProtectedHeader({ alg: 'EdDSA', kid: SIGNING_KID, typ: 'cs-lease+jwt' })
    .sign(privateKey);

  return { lease, serverTime: nowSec };
}

function verifyDeviceHeaders(req: Request, devicePublicKeyBase64: string): { ok: boolean; reason?: string } {
  const deviceId = String(req.headers['x-device-id'] ?? '').trim();
  const timestamp = String(req.headers['x-timestamp'] ?? '').trim();
  const nonce = String(req.headers['x-nonce'] ?? '').trim();
  const sig = String(req.headers['x-signature'] ?? '').trim();

  const tsNum = Number(timestamp);
  const nowSec = Math.floor(Date.now() / 1000);
  if (!deviceId || !nonce || !sig || !Number.isFinite(tsNum) || Math.abs(nowSec - tsNum) > 300) {
    return { ok: false, reason: 'INVALID_HEADERS_OR_CLOCK' };
  }
  if (!consumeNonceOnce(`${deviceId}:${nonce}`)) {
    return { ok: false, reason: 'REPLAY_NONCE' };
  }

  const rawBody = (req as Request & { rawBody?: Buffer }).rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}));
  const canonical = `${req.method.toUpperCase()}\n${req.path}\n${timestamp}\n${nonce}\n${sha256Hex(rawBody)}`;

  try {
    const pubKey = createPublicKey({
      key: Buffer.from(devicePublicKeyBase64, 'base64'),
      format: 'der',
      type: 'spki',
    });
    const ok = cryptoVerify(null, Buffer.from(canonical, 'utf8'), pubKey, Buffer.from(sig, 'base64'));
    return ok ? { ok: true } : { ok: false, reason: 'BAD_SIGNATURE' };
  } catch {
    return { ok: false, reason: 'BAD_KEY' };
  }
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const app = express();
app.set('trust proxy', 1);

// Lưu rawBody để xác minh chữ ký thiết bị chính xác theo từng byte
app.use(
  express.json({
    limit: '256kb',
    verify: (req, _res, buf) => {
      (req as Request & { rawBody?: Buffer }).rawBody = Buffer.from(buf);
    },
  }),
);

// Public Health
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'cartoon-studio-license-server' });
});

// 1. Activate License (Transaction + SELECT ... FOR UPDATE chống race condition vượt max_devices)
app.post('/api/license/activate', rateLimit(20), async (req, res) => {
  const parsed = z
    .object({
      licenseKey: z.string().min(10).max(120),
      deviceId: z.string().uuid(),
      deviceHash: z.string().regex(/^[0-9a-f]{64}$/i),
      fingerprintVersion: z.number().int().min(1).default(1),
      devicePublicKey: z.string().min(32).max(2048),
      deviceLabel: z.string().max(200).optional(),
      appVersion: z.string().max(32).optional(),
      nonce: z.string().min(8).max(128),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json(UNIFORM_LICENSE_ERROR);
    return;
  }

  const input = parsed.data;
  const sigCheck = verifyDeviceHeaders(req, input.devicePublicKey);
  if (!sigCheck.ok) {
    res.status(401).json(UNIFORM_LICENSE_ERROR);
    return;
  }

  const keyHash = hashLicenseKey(input.licenseKey);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const licRes = await client.query(
      `SELECT * FROM licenses WHERE key_hash = $1 AND deleted_at IS NULL FOR UPDATE`,
      [keyHash],
    );
    const lic = licRes.rows[0];
    if (!lic || lic.status !== 'active') {
      await client.query('ROLLBACK');
      res.status(403).json(UNIFORM_LICENSE_ERROR);
      return;
    }

    const now = new Date();
    if (!lic.activated_at && lic.activate_by && new Date(lic.activate_by) < now) {
      await client.query('ROLLBACK');
      res.status(403).json(UNIFORM_LICENSE_ERROR);
      return;
    }

    let expiresAt: Date | null = lic.expires_at ? new Date(lic.expires_at) : null;
    if (!lic.activated_at) {
      expiresAt =
        typeof lic.duration_days === 'number'
          ? new Date(now.getTime() + lic.duration_days * 86_400_000)
          : null;
      await client.query(
        `UPDATE licenses SET activated_at = $1, expires_at = $2 WHERE id = $3`,
        [now, expiresAt, lic.id],
      );
    }

    if (expiresAt && expiresAt <= now) {
      await client.query('ROLLBACK');
      res.status(403).json(UNIFORM_LICENSE_ERROR);
      return;
    }

    // Chống lạm dụng Trial: mỗi device_hash chỉ được dùng 1 trial
    if (lic.is_trial) {
      const priorTrial = await client.query(
        `SELECT 1 FROM license_devices ld
         JOIN licenses l ON l.id = ld.license_id
         WHERE ld.device_hash = $1 AND l.is_trial = TRUE AND l.id <> $2
         LIMIT 1`,
        [input.deviceHash, lic.id],
      );
      if (priorTrial.rowCount && priorTrial.rowCount > 0) {
        await client.query('ROLLBACK');
        res.status(403).json(UNIFORM_LICENSE_ERROR);
        return;
      }
    }

    // Kiểm tra thiết bị hiện hữu hoặc còn slot dưới max_devices
    const existingDev = await client.query(
      `SELECT id, deactivated_at FROM license_devices WHERE license_id = $1 AND device_hash = $2`,
      [lic.id, input.deviceHash],
    );

    let deviceRowId: string;
    if (existingDev.rowCount && existingDev.rowCount > 0) {
      deviceRowId = existingDev.rows[0].id;
      if (existingDev.rows[0].deactivated_at) {
        const countRes = await client.query(
          `SELECT COUNT(*)::int AS cnt FROM license_devices WHERE license_id = $1 AND deactivated_at IS NULL`,
          [lic.id],
        );
        if (countRes.rows[0].cnt >= lic.max_devices) {
          await client.query('ROLLBACK');
          res.status(403).json({
            code: 'MAX_DEVICES_REACHED',
            message: 'Mã bản quyền đã đạt số thiết bị tối đa cho phép.',
          });
          return;
        }
      }
      await client.query(
        `UPDATE license_devices
         SET device_public_key = $1, fingerprint_version = $2, device_label = $3,
             app_version = $4, last_ip = $5, last_seen_at = now(), deactivated_at = NULL
         WHERE id = $6`,
        [
          input.devicePublicKey,
          input.fingerprintVersion,
          input.deviceLabel ?? null,
          input.appVersion ?? null,
          req.ip ?? null,
          deviceRowId,
        ],
      );
    } else {
      const countRes = await client.query(
        `SELECT COUNT(*)::int AS cnt FROM license_devices WHERE license_id = $1 AND deactivated_at IS NULL`,
        [lic.id],
      );
      if (countRes.rows[0].cnt >= lic.max_devices) {
        await client.query('ROLLBACK');
        res.status(403).json({
          code: 'MAX_DEVICES_REACHED',
          message: 'Mã bản quyền đã đạt số thiết bị tối đa cho phép.',
        });
        return;
      }
      const inserted = await client.query(
        `INSERT INTO license_devices
         (license_id, device_hash, device_public_key, fingerprint_version, device_label, app_version, last_ip, last_seen_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, now())
         RETURNING id`,
        [
          lic.id,
          input.deviceHash,
          input.devicePublicKey,
          input.fingerprintVersion,
          input.deviceLabel ?? null,
          input.appVersion ?? null,
          req.ip ?? null,
        ],
      );
      deviceRowId = inserted.rows[0].id;
    }

    await client.query(
      `INSERT INTO license_events (license_id, actor, event_type, details)
       VALUES ($1, $2, 'DEVICE_ACTIVATED', $3::jsonb)`,
      [lic.id, `device:${deviceRowId}`, JSON.stringify({ appVersion: input.appVersion, ip: req.ip })],
    );

    await client.query('COMMIT');

    const signed = await signLease({
      licenseId: lic.id,
      deviceId: deviceRowId,
      devicePublicKeyBase64: input.devicePublicKey,
      plan: lic.plan,
      features: Array.isArray(lic.features) ? lic.features : [],
      nonce: input.nonce,
      licenseExpiresAt: expiresAt,
    });

    res.json(signed);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('[activate] error:', err);
    res.status(500).json({ code: 'INTERNAL_ERROR', message: 'Lỗi máy chủ khi kích hoạt bản quyền.' });
  } finally {
    client.release();
  }
});

// 2. Validate & Heartbeat (cấp lại lease mới sau khi xác minh chữ ký thiết bị)
async function handleValidateOrHeartbeat(req: Request, res: Response) {
  const parsed = z
    .object({
      deviceHash: z.string().regex(/^[0-9a-f]{64}$/i),
      appVersion: z.string().max(32).optional(),
      nonce: z.string().min(8).max(128),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json(UNIFORM_LICENSE_ERROR);
    return;
  }

  const rowRes = await pool.query(
    `SELECT ld.id AS device_row_id, ld.device_public_key, ld.deactivated_at,
            l.id AS license_id, l.status, l.deleted_at, l.expires_at, l.plan, l.features
     FROM license_devices ld
     JOIN licenses l ON l.id = ld.license_id
     WHERE ld.device_hash = $1 AND ld.deactivated_at IS NULL
     ORDER BY ld.last_seen_at DESC NULLS LAST
     LIMIT 1`,
    [parsed.data.deviceHash],
  );

  const row = rowRes.rows[0];
  if (!row || row.deleted_at || row.status !== 'active') {
    res.status(403).json(UNIFORM_LICENSE_ERROR);
    return;
  }

  const sigCheck = verifyDeviceHeaders(req, row.device_public_key);
  if (!sigCheck.ok) {
    res.status(401).json(UNIFORM_LICENSE_ERROR);
    return;
  }

  const expiresAt = row.expires_at ? new Date(row.expires_at) : null;
  if (expiresAt && expiresAt <= new Date()) {
    res.status(403).json(UNIFORM_LICENSE_ERROR);
    return;
  }

  await pool.query(
    `UPDATE license_devices SET last_seen_at = now(), last_ip = $1, app_version = COALESCE($2, app_version) WHERE id = $3`,
    [req.ip ?? null, parsed.data.appVersion ?? null, row.device_row_id],
  );

  const signed = await signLease({
    licenseId: row.license_id,
    deviceId: row.device_row_id,
    devicePublicKeyBase64: row.device_public_key,
    plan: row.plan,
    features: Array.isArray(row.features) ? row.features : [],
    nonce: parsed.data.nonce,
    licenseExpiresAt: expiresAt,
  });

  res.json(signed);
}

app.post('/api/license/validate', rateLimit(60), handleValidateOrHeartbeat);
app.post('/api/license/heartbeat', rateLimit(60), handleValidateOrHeartbeat);

// 3. Deactivate thiết bị hiện tại (giới hạn tự hủy tối đa 3 lần / 30 ngày / key)
app.post('/api/license/deactivate', rateLimit(15), async (req, res) => {
  const parsed = z
    .object({
      deviceHash: z.string().regex(/^[0-9a-f]{64}$/i),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json(UNIFORM_LICENSE_ERROR);
    return;
  }

  const rowRes = await pool.query(
    `SELECT ld.id AS device_row_id, ld.device_public_key, ld.license_id
     FROM license_devices ld
     WHERE ld.device_hash = $1 AND ld.deactivated_at IS NULL
     LIMIT 1`,
    [parsed.data.deviceHash],
  );
  const row = rowRes.rows[0];
  if (!row) {
    res.status(404).json(UNIFORM_LICENSE_ERROR);
    return;
  }

  const sigCheck = verifyDeviceHeaders(req, row.device_public_key);
  if (!sigCheck.ok) {
    res.status(401).json(UNIFORM_LICENSE_ERROR);
    return;
  }

  const recentDeact = await pool.query(
    `SELECT COUNT(*)::int AS cnt FROM license_events
     WHERE license_id = $1 AND event_type = 'DEVICE_DEACTIVATED' AND created_at > now() - interval '30 days'`,
    [row.license_id],
  );
  if (recentDeact.rows[0].cnt >= 3) {
    res.status(429).json({
      code: 'DEACTIVATE_LIMIT_EXCEEDED',
      message: 'Đã vượt quá 3 lần tự hủy thiết bị trong 30 ngày. Vui lòng liên hệ hỗ trợ để đặt lại.',
    });
    return;
  }

  await pool.query(`UPDATE license_devices SET deactivated_at = now() WHERE id = $1`, [row.device_row_id]);
  await pool.query(
    `INSERT INTO license_events (license_id, actor, event_type, details)
     VALUES ($1, $2, 'DEVICE_DEACTIVATED', $3::jsonb)`,
    [row.license_id, `device:${row.device_row_id}`, JSON.stringify({ ip: req.ip })],
  );
  res.json({ ok: true });
});

// 4. Admin API (yêu cầu tách host/VPN + MFA ở lớp Gateway/Auth trong production)
function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const auth = String(req.headers.authorization ?? '');
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!ADMIN_API_TOKEN || !token || token !== ADMIN_API_TOKEN) {
    res.status(401).json({ code: 'ADMIN_UNAUTHORIZED', message: 'Không có quyền quản trị.' });
    return;
  }
  next();
}

app.post('/api/admin/licenses', requireAdmin, async (req, res) => {
  const body = z
    .object({
      customerName: z.string().max(200).optional(),
      customerEmail: z.string().email().max(320).optional(),
      orderRef: z.string().max(100).optional(),
      plan: z.enum(['TRIAL', 'WEEK', 'MONTH', 'YEAR', 'LIFETIME']),
      durationDays: z.number().int().positive().nullable().optional(),
      maxDevices: z.number().int().min(1).max(20).default(1),
      features: z.array(z.string()).default(['ai-script', 'tts', 'video-render', 'export-mp4']),
      dailyAiQuota: z.number().int().min(0).default(200),
      notes: z.string().max(2000).optional(),
      createdBy: z.string().uuid(),
    })
    .parse(req.body);

  const defaultDays: Record<string, number | null> = {
    TRIAL: 3,
    WEEK: 7,
    MONTH: 30,
    YEAR: 365,
    LIFETIME: null,
  };
  const durationDays = body.durationDays !== undefined ? body.durationDays : defaultDays[body.plan];
  const rawKey = generateRawLicenseKey();
  const keyHash = hashLicenseKey(rawKey);

  const inserted = await pool.query(
    `INSERT INTO licenses
     (key_hash, customer_name, customer_email, order_ref, plan, is_trial, duration_days,
      activate_by, max_devices, features, daily_ai_quota, notes, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, now() + interval '180 days', $8, $9::jsonb, $10, $11, $12)
     RETURNING id, plan, status, duration_days, max_devices, features, daily_ai_quota, issued_at`,
    [
      keyHash,
      body.customerName ?? null,
      body.customerEmail ?? null,
      body.orderRef ?? null,
      body.plan,
      body.plan === 'TRIAL',
      durationDays,
      body.maxDevices,
      JSON.stringify(body.features),
      body.dailyAiQuota,
      body.notes ?? null,
      body.createdBy,
    ],
  );

  await pool.query(
    `INSERT INTO license_events (license_id, actor, event_type, details)
     VALUES ($1, $2, 'LICENSE_CREATED', $3::jsonb)`,
    [inserted.rows[0].id, `admin:${body.createdBy}`, JSON.stringify({ plan: body.plan, maxDevices: body.maxDevices })],
  );

  // Chỉ trả về rawKey đúng một lần duy nhất (không bao giờ lưu hay log rawKey)
  res.status(201).json({
    license: inserted.rows[0],
    rawLicenseKey: rawKey,
  });
});

app.post('/api/admin/licenses/:id/revoke', requireAdmin, async (req, res) => {
  const body = z.object({ reason: z.string().min(3).max(500), actor: z.string().min(2).max(100) }).parse(req.body);
  const updated = await pool.query(
    `UPDATE licenses SET status = 'revoked', revoked_reason = $1 WHERE id = $2 AND deleted_at IS NULL RETURNING id, status`,
    [body.reason, req.params.id],
  );
  if (!updated.rowCount) {
    res.status(404).json({ message: 'Không tìm thấy mã bản quyền.' });
    return;
  }
  await pool.query(
    `INSERT INTO license_events (license_id, actor, event_type, details)
     VALUES ($1, $2, 'LICENSE_REVOKED', $3::jsonb)`,
    [req.params.id, body.actor, JSON.stringify({ reason: body.reason })],
  );
  res.json({ ok: true, license: updated.rows[0] });
});

app.delete('/api/admin/licenses/:id', requireAdmin, async (req, res) => {
  const actor = String(req.headers['x-admin-actor'] ?? 'admin');
  const updated = await pool.query(
    `UPDATE licenses SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL RETURNING id`,
    [req.params.id],
  );
  if (!updated.rowCount) {
    res.status(404).json({ message: 'Không tìm thấy mã bản quyền.' });
    return;
  }
  await pool.query(
    `INSERT INTO license_events (license_id, actor, event_type, details)
     VALUES ($1, $2, 'LICENSE_SOFT_DELETED', '{}'::jsonb)`,
    [req.params.id, actor],
  );
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`Cartoon Studio License Server listening on port ${PORT}`);
});
