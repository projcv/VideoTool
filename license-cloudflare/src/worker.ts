import { Hono, type Context } from 'hono';
import { cors } from 'hono/cors';
import { CompactSign, importPKCS8 } from 'jose';
import { z } from 'zod';

export interface Env {
  DB: D1Database;
  ASSETS?: Fetcher;
  LEASE_TTL_HOURS?: string;
  LEASE_REFRESH_HOURS?: string;
  MIN_APP_VERSION?: string;
  LICENSE_SIGNING_KID?: string;
  LICENSE_SIGNING_PRIVATE_KEY_PEM: string;
  ADMIN_API_TOKEN: string;
}

const UNIFORM_LICENSE_ERROR = {
  code: 'LICENSE_INVALID',
  message: 'Mã bản quyền không hợp lệ hoặc không thể sử dụng trên thiết bị này.',
};

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const enc = new TextEncoder();

function randomBytes(len: number): Uint8Array {
  const buf = new Uint8Array(len);
  crypto.getRandomValues(buf);
  return buf;
}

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

async function sha256Hex(value: string | Uint8Array): Promise<string> {
  const bytes = typeof value === 'string' ? enc.encode(value) : value;
  const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function hashLicenseKey(key: string): Promise<string> {
  return sha256Hex(normalizeKey(key));
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64.trim());
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function parseJsonArray(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map(String);
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function consumeNonceOnce(db: D1Database, nonceKey: string, ttlMs = 10 * 60 * 1000): Promise<boolean> {
  const now = Date.now();
  await db.prepare('DELETE FROM used_nonces WHERE expires_at <= ?').bind(now).run();
  const res = await db
    .prepare('INSERT OR IGNORE INTO used_nonces (nonce_key, expires_at) VALUES (?, ?)')
    .bind(nonceKey, now + ttlMs)
    .run();
  return (res.meta.changes ?? 0) > 0;
}

async function verifyDeviceHeaders(
  req: Request,
  path: string,
  rawBody: Uint8Array,
  devicePublicKeyBase64: string,
  db: D1Database,
): Promise<{ ok: boolean; reason?: string }> {
  const deviceId = (req.headers.get('x-device-id') ?? '').trim();
  const timestamp = (req.headers.get('x-timestamp') ?? '').trim();
  const nonce = (req.headers.get('x-nonce') ?? '').trim();
  const sig = (req.headers.get('x-signature') ?? '').trim();

  const tsNum = Number(timestamp);
  const nowSec = Math.floor(Date.now() / 1000);
  if (!deviceId || !nonce || !sig || !Number.isFinite(tsNum) || Math.abs(nowSec - tsNum) > 300) {
    return { ok: false, reason: 'INVALID_HEADERS_OR_CLOCK' };
  }

  const fresh = await consumeNonceOnce(db, `${deviceId}:${nonce}`);
  if (!fresh) {
    return { ok: false, reason: 'REPLAY_NONCE' };
  }

  const bodyHash = await sha256Hex(rawBody);
  const canonical = `${req.method.toUpperCase()}\n${path}\n${timestamp}\n${nonce}\n${bodyHash}`;

  try {
    const pubBytes = base64ToBytes(devicePublicKeyBase64);
    const sigBytes = base64ToBytes(sig);
    const key = await crypto.subtle.importKey('spki', pubBytes as BufferSource, { name: 'Ed25519' }, false, ['verify']);
    const ok = await crypto.subtle.verify('Ed25519', key, sigBytes as BufferSource, enc.encode(canonical) as BufferSource);
    return ok ? { ok: true } : { ok: false, reason: 'BAD_SIGNATURE' };
  } catch {
    return { ok: false, reason: 'BAD_KEY' };
  }
}

async function signLease(
  env: Env,
  params: {
    licenseId: string;
    deviceId: string;
    devicePublicKeyBase64: string;
    plan: string;
    features: string[];
    nonce: string;
    licenseExpiresAt: Date | null;
  },
): Promise<{ lease: string; serverTime: number }> {
  const pem = (env.LICENSE_SIGNING_PRIVATE_KEY_PEM ?? '').replace(/\\n/g, '\n').trim();
  if (!pem) {
    throw new Error('Thiếu secret LICENSE_SIGNING_PRIVATE_KEY_PEM trên Cloudflare Worker.');
  }

  const ttlHours = Number(env.LEASE_TTL_HOURS ?? 72);
  const refreshHours = Number(env.LEASE_REFRESH_HOURS ?? 12);
  const minApp = (env.MIN_APP_VERSION ?? '1.0.0').trim();
  const kid = (env.LICENSE_SIGNING_KID ?? '2026-12').trim();

  const nowSec = Math.floor(Date.now() / 1000);
  const rawExp = nowSec + ttlHours * 3600;
  const licenseExpSec = params.licenseExpiresAt ? Math.floor(params.licenseExpiresAt.getTime() / 1000) : null;
  const exp = licenseExpSec ? Math.min(rawExp, licenseExpSec) : rawExp;
  const refreshAfter = Math.min(exp, nowSec + refreshHours * 3600);

  const payload = {
    iss: 'cartoon-studio-license',
    aud: 'cartoon-studio',
    jti: crypto.randomUUID(),
    iat: nowSec,
    exp,
    lic: params.licenseId,
    dev: params.deviceId,
    dpk: await sha256Hex(params.devicePublicKeyBase64.trim()),
    plan: params.plan,
    feat: params.features,
    nonce: params.nonce,
    refreshAfter,
    minApp,
    licenseExpiresAt: params.licenseExpiresAt ? params.licenseExpiresAt.toISOString() : null,
  };

  const privateKey = await importPKCS8(pem, 'EdDSA');
  const lease = await new CompactSign(enc.encode(JSON.stringify(payload)))
    .setProtectedHeader({ alg: 'EdDSA', kid, typ: 'cs-lease+jwt' })
    .sign(privateKey);

  return { lease, serverTime: nowSec };
}

function getClientIp(req: Request): string | null {
  return req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for') ?? null;
}

const app = new Hono<{ Bindings: Env }>();

app.use('/api/*', cors({ origin: '*', allowMethods: ['GET', 'POST', 'DELETE', 'OPTIONS'], allowHeaders: ['*'] }));

app.get('/api/health', (c) => {
  return c.json({ ok: true, service: 'cartoon-studio-license-cloudflare' });
});

// 1. Activate License
app.post('/api/license/activate', async (c) => {
  const rawBytes = new Uint8Array(await c.req.raw.clone().arrayBuffer());
  let bodyJson: unknown;
  try {
    bodyJson = JSON.parse(new TextDecoder().decode(rawBytes));
  } catch {
    return c.json(UNIFORM_LICENSE_ERROR, 400);
  }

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
    .safeParse(bodyJson);

  if (!parsed.success) {
    return c.json(UNIFORM_LICENSE_ERROR, 400);
  }

  const input = parsed.data;
  const sigCheck = await verifyDeviceHeaders(c.req.raw, '/api/license/activate', rawBytes, input.devicePublicKey, c.env.DB);
  if (!sigCheck.ok) {
    return c.json(UNIFORM_LICENSE_ERROR, 401);
  }

  const keyHash = await hashLicenseKey(input.licenseKey);
  const lic = await c.env.DB.prepare('SELECT * FROM licenses WHERE key_hash = ? AND deleted_at IS NULL')
    .bind(keyHash)
    .first<Record<string, unknown>>();

  if (!lic || lic.status !== 'active') {
    return c.json(UNIFORM_LICENSE_ERROR, 403);
  }

  const now = new Date();
  if (!lic.activated_at && lic.activate_by && new Date(String(lic.activate_by)) < now) {
    return c.json(UNIFORM_LICENSE_ERROR, 403);
  }

  let expiresAt: Date | null = lic.expires_at ? new Date(String(lic.expires_at)) : null;
  if (!lic.activated_at) {
    expiresAt =
      typeof lic.duration_days === 'number'
        ? new Date(now.getTime() + lic.duration_days * 86_400_000)
        : null;
    await c.env.DB.prepare('UPDATE licenses SET activated_at = ?, expires_at = ? WHERE id = ? AND activated_at IS NULL')
      .bind(now.toISOString(), expiresAt ? expiresAt.toISOString() : null, lic.id)
      .run();
  }

  if (expiresAt && expiresAt <= now) {
    return c.json(UNIFORM_LICENSE_ERROR, 403);
  }

  if (Number(lic.is_trial) === 1) {
    const priorTrial = await c.env.DB.prepare(
      `SELECT 1 AS found FROM license_devices ld
       JOIN licenses l ON l.id = ld.license_id
       WHERE ld.device_hash = ? AND l.is_trial = 1 AND l.id != ?
       LIMIT 1`,
    )
      .bind(input.deviceHash, lic.id)
      .first();
    if (priorTrial) {
      return c.json(UNIFORM_LICENSE_ERROR, 403);
    }
  }

  const existingDev = await c.env.DB.prepare(
    'SELECT id, deactivated_at FROM license_devices WHERE license_id = ? AND device_hash = ?',
  )
    .bind(lic.id, input.deviceHash)
    .first<{ id: string; deactivated_at: string | null }>();

  const ip = getClientIp(c.req.raw);
  const nowIso = now.toISOString();
  let deviceRowId: string;

  if (existingDev) {
    deviceRowId = existingDev.id;
    if (existingDev.deactivated_at) {
      const cntRow = await c.env.DB.prepare(
        'SELECT COUNT(*) AS cnt FROM license_devices WHERE license_id = ? AND deactivated_at IS NULL',
      )
        .bind(lic.id)
        .first<{ cnt: number }>();
      if ((cntRow?.cnt ?? 0) >= Number(lic.max_devices)) {
        return c.json(
          { code: 'MAX_DEVICES_REACHED', message: 'Mã bản quyền đã đạt số thiết bị tối đa cho phép.' },
          403,
        );
      }
    }
    await c.env.DB.prepare(
      `UPDATE license_devices
       SET device_public_key = ?, fingerprint_version = ?, device_label = ?,
           app_version = ?, last_ip = ?, last_seen_at = ?, deactivated_at = NULL
       WHERE id = ?`,
    )
      .bind(
        input.devicePublicKey,
        input.fingerprintVersion,
        input.deviceLabel ?? null,
        input.appVersion ?? null,
        ip,
        nowIso,
        deviceRowId,
      )
      .run();
  } else {
    const cntRow = await c.env.DB.prepare(
      'SELECT COUNT(*) AS cnt FROM license_devices WHERE license_id = ? AND deactivated_at IS NULL',
    )
      .bind(lic.id)
      .first<{ cnt: number }>();
    if ((cntRow?.cnt ?? 0) >= Number(lic.max_devices)) {
      return c.json(
        { code: 'MAX_DEVICES_REACHED', message: 'Mã bản quyền đã đạt số thiết bị tối đa cho phép.' },
        403,
      );
    }
    deviceRowId = crypto.randomUUID();
    await c.env.DB.prepare(
      `INSERT INTO license_devices
       (id, license_id, device_hash, device_public_key, fingerprint_version, device_label, app_version, last_ip, activated_at, last_seen_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        deviceRowId,
        lic.id,
        input.deviceHash,
        input.devicePublicKey,
        input.fingerprintVersion,
        input.deviceLabel ?? null,
        input.appVersion ?? null,
        ip,
        nowIso,
        nowIso,
      )
      .run();
  }

  await c.env.DB.prepare(
    'INSERT INTO license_events (id, license_id, actor, event_type, details, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  )
    .bind(
      crypto.randomUUID(),
      lic.id,
      `device:${deviceRowId}`,
      'DEVICE_ACTIVATED',
      JSON.stringify({ appVersion: input.appVersion ?? null, ip }),
      nowIso,
    )
    .run();

  const signed = await signLease(c.env, {
    licenseId: String(lic.id),
    deviceId: deviceRowId,
    devicePublicKeyBase64: input.devicePublicKey,
    plan: String(lic.plan),
    features: parseJsonArray(lic.features),
    nonce: input.nonce,
    licenseExpiresAt: expiresAt,
  });

  return c.json(signed);
});

// 2. Validate & Heartbeat
async function handleValidateOrHeartbeat(c: Context<{ Bindings: Env }>, path: string) {
  const rawBytes = new Uint8Array(await c.req.raw.clone().arrayBuffer());
  let bodyJson: unknown;
  try {
    bodyJson = JSON.parse(new TextDecoder().decode(rawBytes));
  } catch {
    return c.json(UNIFORM_LICENSE_ERROR, 400);
  }

  const parsed = z
    .object({
      deviceHash: z.string().regex(/^[0-9a-f]{64}$/i),
      appVersion: z.string().max(32).optional(),
      nonce: z.string().min(8).max(128),
    })
    .safeParse(bodyJson);

  if (!parsed.success) {
    return c.json(UNIFORM_LICENSE_ERROR, 400);
  }

  const row = await c.env.DB.prepare(
    `SELECT ld.id AS device_row_id, ld.device_public_key, ld.deactivated_at,
            l.id AS license_id, l.status, l.deleted_at, l.expires_at, l.plan, l.features
     FROM license_devices ld
     JOIN licenses l ON l.id = ld.license_id
     WHERE ld.device_hash = ? AND ld.deactivated_at IS NULL
     ORDER BY ld.last_seen_at DESC
     LIMIT 1`,
  )
    .bind(parsed.data.deviceHash)
    .first<Record<string, unknown>>();

  if (!row || row.deleted_at || row.status !== 'active') {
    return c.json(UNIFORM_LICENSE_ERROR, 403);
  }

  const sigCheck = await verifyDeviceHeaders(
    c.req.raw,
    path,
    rawBytes,
    String(row.device_public_key),
    c.env.DB,
  );
  if (!sigCheck.ok) {
    return c.json(UNIFORM_LICENSE_ERROR, 401);
  }

  const expiresAt = row.expires_at ? new Date(String(row.expires_at)) : null;
  if (expiresAt && expiresAt <= new Date()) {
    return c.json(UNIFORM_LICENSE_ERROR, 403);
  }

  const ip = getClientIp(c.req.raw);
  await c.env.DB.prepare(
    'UPDATE license_devices SET last_seen_at = ?, last_ip = ?, app_version = COALESCE(?, app_version) WHERE id = ?',
  )
    .bind(new Date().toISOString(), ip, parsed.data.appVersion ?? null, row.device_row_id)
    .run();

  const signed = await signLease(c.env, {
    licenseId: String(row.license_id),
    deviceId: String(row.device_row_id),
    devicePublicKeyBase64: String(row.device_public_key),
    plan: String(row.plan),
    features: parseJsonArray(row.features),
    nonce: parsed.data.nonce,
    licenseExpiresAt: expiresAt,
  });

  return c.json(signed);
}

app.post('/api/license/validate', (c) => handleValidateOrHeartbeat(c, '/api/license/validate'));
app.post('/api/license/heartbeat', (c) => handleValidateOrHeartbeat(c, '/api/license/heartbeat'));

// 3. Deactivate Device
app.post('/api/license/deactivate', async (c) => {
  const rawBytes = new Uint8Array(await c.req.raw.clone().arrayBuffer());
  let bodyJson: unknown;
  try {
    bodyJson = JSON.parse(new TextDecoder().decode(rawBytes));
  } catch {
    return c.json(UNIFORM_LICENSE_ERROR, 400);
  }

  const parsed = z.object({ deviceHash: z.string().regex(/^[0-9a-f]{64}$/i) }).safeParse(bodyJson);
  if (!parsed.success) {
    return c.json(UNIFORM_LICENSE_ERROR, 400);
  }

  const row = await c.env.DB.prepare(
    `SELECT id AS device_row_id, device_public_key, license_id
     FROM license_devices
     WHERE device_hash = ? AND deactivated_at IS NULL
     LIMIT 1`,
  )
    .bind(parsed.data.deviceHash)
    .first<{ device_row_id: string; device_public_key: string; license_id: string }>();

  if (!row) {
    return c.json(UNIFORM_LICENSE_ERROR, 404);
  }

  const sigCheck = await verifyDeviceHeaders(
    c.req.raw,
    '/api/license/deactivate',
    rawBytes,
    row.device_public_key,
    c.env.DB,
  );
  if (!sigCheck.ok) {
    return c.json(UNIFORM_LICENSE_ERROR, 401);
  }

  const cutoffIso = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const recentDeact = await c.env.DB.prepare(
    `SELECT COUNT(*) AS cnt FROM license_events
     WHERE license_id = ? AND event_type = 'DEVICE_DEACTIVATED' AND created_at > ?`,
  )
    .bind(row.license_id, cutoffIso)
    .first<{ cnt: number }>();

  if ((recentDeact?.cnt ?? 0) >= 3) {
    return c.json(
      {
        code: 'DEACTIVATE_LIMIT_EXCEEDED',
        message: 'Đã vượt quá 3 lần tự hủy thiết bị trong 30 ngày. Vui lòng liên hệ hỗ trợ để đặt lại.',
      },
      429,
    );
  }

  const nowIso = new Date().toISOString();
  await c.env.DB.prepare('UPDATE license_devices SET deactivated_at = ? WHERE id = ?')
    .bind(nowIso, row.device_row_id)
    .run();
  await c.env.DB.prepare(
    'INSERT INTO license_events (id, license_id, actor, event_type, details, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  )
    .bind(
      crypto.randomUUID(),
      row.license_id,
      `device:${row.device_row_id}`,
      'DEVICE_DEACTIVATED',
      JSON.stringify({ ip: getClientIp(c.req.raw) }),
      nowIso,
    )
    .run();

  return c.json({ ok: true });
});

// 4. Admin Auth Middleware
app.use('/api/admin/*', async (c, next) => {
  const auth = c.req.header('authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const expected = (c.env.ADMIN_API_TOKEN ?? '').trim();
  if (!expected || !token || !timingSafeEqual(token, expected)) {
    return c.json({ code: 'ADMIN_UNAUTHORIZED', message: 'Không có quyền quản trị.' }, 401);
  }
  await next();
});

app.get('/api/admin/stats', async (c) => {
  const licStats = await c.env.DB.prepare(
    `SELECT
       COUNT(*) AS total,
       SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active,
       SUM(CASE WHEN status = 'suspended' THEN 1 ELSE 0 END) AS suspended,
       SUM(CASE WHEN status = 'revoked' THEN 1 ELSE 0 END) AS revoked,
       SUM(CASE WHEN is_trial = 1 THEN 1 ELSE 0 END) AS trial,
       SUM(CASE WHEN plan = 'LIFETIME' THEN 1 ELSE 0 END) AS lifetime
     FROM licenses WHERE deleted_at IS NULL`,
  ).first();
  const devStats = await c.env.DB.prepare(
    'SELECT COUNT(*) AS activeDevices FROM license_devices WHERE deactivated_at IS NULL',
  ).first();
  return c.json({
    total: Number(licStats?.total ?? 0),
    active: Number(licStats?.active ?? 0),
    suspended: Number(licStats?.suspended ?? 0),
    revoked: Number(licStats?.revoked ?? 0),
    trial: Number(licStats?.trial ?? 0),
    lifetime: Number(licStats?.lifetime ?? 0),
    activeDevices: Number(devStats?.activeDevices ?? 0),
  });
});

app.get('/api/admin/licenses', async (c) => {
  const q = (c.req.query('q') ?? '').trim().toLowerCase();
  const status = (c.req.query('status') ?? '').trim();
  const plan = (c.req.query('plan') ?? '').trim();

  const conditions: string[] = ['l.deleted_at IS NULL'];
  const binds: unknown[] = [];

  if (status && ['active', 'suspended', 'revoked'].includes(status)) {
    conditions.push('l.status = ?');
    binds.push(status);
  }
  if (plan && ['TRIAL', 'WEEK', 'MONTH', 'YEAR', 'LIFETIME'].includes(plan)) {
    conditions.push('l.plan = ?');
    binds.push(plan);
  }
  if (q) {
    conditions.push('(lower(coalesce(l.customer_name, \'\')) LIKE ? OR lower(coalesce(l.customer_email, \'\')) LIKE ? OR lower(coalesce(l.order_ref, \'\')) LIKE ?)');
    binds.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }

  const sql = `
    SELECT l.*,
      (SELECT COUNT(*) FROM license_devices ld WHERE ld.license_id = l.id AND ld.deactivated_at IS NULL) AS active_devices
    FROM licenses l
    WHERE ${conditions.join(' AND ')}
    ORDER BY l.issued_at DESC
    LIMIT 200
  `;
  const rows = await c.env.DB.prepare(sql).bind(...binds).all();
  return c.json({
    licenses: (rows.results ?? []).map((r: any) => ({
      ...r,
      features: parseJsonArray(r.features),
      is_trial: Boolean(r.is_trial),
    })),
  });
});

app.get('/api/admin/licenses/:id', async (c) => {
  const id = c.req.param('id');
  const lic = await c.env.DB.prepare('SELECT * FROM licenses WHERE id = ? AND deleted_at IS NULL')
    .bind(id)
    .first<Record<string, unknown>>();
  if (!lic) {
    return c.json({ message: 'Không tìm thấy mã bản quyền.' }, 404);
  }
  const devices = await c.env.DB.prepare(
    'SELECT id, device_hash, device_label, app_version, last_ip, activated_at, last_seen_at, deactivated_at FROM license_devices WHERE license_id = ? ORDER BY activated_at DESC',
  )
    .bind(id)
    .all();
  const events = await c.env.DB.prepare(
    'SELECT id, actor, event_type, details, created_at FROM license_events WHERE license_id = ? ORDER BY created_at DESC LIMIT 50',
  )
    .bind(id)
    .all();

  return c.json({
    license: { ...lic, features: parseJsonArray(lic.features), is_trial: Boolean(lic.is_trial) },
    devices: devices.results ?? [],
    events: events.results ?? [],
  });
});

app.post('/api/admin/licenses', async (c) => {
  const raw = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      customerName: z.string().max(200).optional(),
      customerEmail: z.string().email().max(320).optional().or(z.literal('')),
      orderRef: z.string().max(100).optional(),
      plan: z.enum(['TRIAL', 'WEEK', 'MONTH', 'YEAR', 'LIFETIME']),
      durationDays: z.number().int().positive().nullable().optional(),
      maxDevices: z.number().int().min(1).max(20).default(1),
      features: z.array(z.string()).default(['ai-script', 'tts', 'video-render', 'export-mp4']),
      dailyAiQuota: z.number().int().min(0).default(200),
      notes: z.string().max(2000).optional(),
      createdBy: z.string().max(100).default('admin-web'),
    })
    .safeParse(raw);

  if (!parsed.success) {
    return c.json({ message: 'Dữ liệu tạo key không hợp lệ.', issues: parsed.error.issues }, 400);
  }

  const body = parsed.data;
  const defaultDays: Record<string, number | null> = {
    TRIAL: 3,
    WEEK: 7,
    MONTH: 30,
    YEAR: 365,
    LIFETIME: null,
  };
  const durationDays =
    body.plan === 'LIFETIME'
      ? null
      : body.durationDays !== undefined
        ? body.durationDays
        : defaultDays[body.plan];

  const id = crypto.randomUUID();
  const rawKey = generateRawLicenseKey();
  const keyHash = await hashLicenseKey(rawKey);
  const now = new Date();
  const nowIso = now.toISOString();
  const activateByIso = new Date(now.getTime() + 180 * 86_400_000).toISOString();

  await c.env.DB.prepare(
    `INSERT INTO licenses
     (id, key_hash, customer_name, customer_email, order_ref, plan, is_trial, status, duration_days,
      activate_by, max_devices, features, daily_ai_quota, notes, issued_at, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      keyHash,
      body.customerName?.trim() || null,
      body.customerEmail?.trim() || null,
      body.orderRef?.trim() || null,
      body.plan,
      body.plan === 'TRIAL' ? 1 : 0,
      durationDays,
      activateByIso,
      body.maxDevices,
      JSON.stringify(body.features),
      body.dailyAiQuota,
      body.notes?.trim() || null,
      nowIso,
      body.createdBy,
    )
    .run();

  await c.env.DB.prepare(
    'INSERT INTO license_events (id, license_id, actor, event_type, details, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  )
    .bind(
      crypto.randomUUID(),
      id,
      `admin:${body.createdBy}`,
      'LICENSE_CREATED',
      JSON.stringify({ plan: body.plan, durationDays, maxDevices: body.maxDevices }),
      nowIso,
    )
    .run();

  return c.json(
    {
      license: {
        id,
        plan: body.plan,
        status: 'active',
        duration_days: durationDays,
        max_devices: body.maxDevices,
        features: body.features,
        daily_ai_quota: body.dailyAiQuota,
        issued_at: nowIso,
      },
      rawLicenseKey: rawKey,
    },
    201,
  );
});

app.post('/api/admin/licenses/:id/revoke', async (c) => {
  const id = c.req.param('id');
  const raw = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      reason: z.string().min(2).max(500).default('Thu hồi từ Admin Web'),
      actor: z.string().min(2).max(100).default('admin-web'),
    })
    .safeParse(raw);
  if (!parsed.success) {
    return c.json({ message: 'Lý do thu hồi không hợp lệ.' }, 400);
  }

  const res = await c.env.DB.prepare(
    "UPDATE licenses SET status = 'revoked', revoked_reason = ? WHERE id = ? AND deleted_at IS NULL",
  )
    .bind(parsed.data.reason, id)
    .run();

  if ((res.meta.changes ?? 0) === 0) {
    return c.json({ message: 'Không tìm thấy mã bản quyền.' }, 404);
  }

  await c.env.DB.prepare(
    'INSERT INTO license_events (id, license_id, actor, event_type, details, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  )
    .bind(
      crypto.randomUUID(),
      id,
      parsed.data.actor,
      'LICENSE_REVOKED',
      JSON.stringify({ reason: parsed.data.reason }),
      new Date().toISOString(),
    )
    .run();

  return c.json({ ok: true });
});

app.post('/api/admin/licenses/:id/suspend', async (c) => {
  const id = c.req.param('id');
  const res = await c.env.DB.prepare(
    "UPDATE licenses SET status = 'suspended' WHERE id = ? AND deleted_at IS NULL",
  )
    .bind(id)
    .run();
  if ((res.meta.changes ?? 0) === 0) {
    return c.json({ message: 'Không tìm thấy mã bản quyền.' }, 404);
  }
  await c.env.DB.prepare(
    'INSERT INTO license_events (id, license_id, actor, event_type, details, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  )
    .bind(crypto.randomUUID(), id, 'admin-web', 'LICENSE_SUSPENDED', '{}', new Date().toISOString())
    .run();
  return c.json({ ok: true });
});

app.post('/api/admin/licenses/:id/reactivate', async (c) => {
  const id = c.req.param('id');
  const res = await c.env.DB.prepare(
    "UPDATE licenses SET status = 'active', revoked_reason = NULL WHERE id = ? AND deleted_at IS NULL",
  )
    .bind(id)
    .run();
  if ((res.meta.changes ?? 0) === 0) {
    return c.json({ message: 'Không tìm thấy mã bản quyền.' }, 404);
  }
  await c.env.DB.prepare(
    'INSERT INTO license_events (id, license_id, actor, event_type, details, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  )
    .bind(crypto.randomUUID(), id, 'admin-web', 'LICENSE_REACTIVATED', '{}', new Date().toISOString())
    .run();
  return c.json({ ok: true });
});

app.post('/api/admin/licenses/:id/devices/:deviceId/deactivate', async (c) => {
  const licenseId = c.req.param('id');
  const deviceId = c.req.param('deviceId');
  const nowIso = new Date().toISOString();
  const res = await c.env.DB.prepare(
    'UPDATE license_devices SET deactivated_at = ? WHERE id = ? AND license_id = ? AND deactivated_at IS NULL',
  )
    .bind(nowIso, deviceId, licenseId)
    .run();
  if ((res.meta.changes ?? 0) === 0) {
    return c.json({ message: 'Không tìm thấy thiết bị đang hoạt động.' }, 404);
  }
  await c.env.DB.prepare(
    'INSERT INTO license_events (id, license_id, actor, event_type, details, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  )
    .bind(
      crypto.randomUUID(),
      licenseId,
      'admin-web',
      'ADMIN_DEVICE_DEACTIVATED',
      JSON.stringify({ deviceId }),
      nowIso,
    )
    .run();
  return c.json({ ok: true });
});

app.delete('/api/admin/licenses/:id', async (c) => {
  const id = c.req.param('id');
  const actor = c.req.header('x-admin-actor') ?? 'admin-web';
  const nowIso = new Date().toISOString();
  const res = await c.env.DB.prepare(
    'UPDATE licenses SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL',
  )
    .bind(nowIso, id)
    .run();
  if ((res.meta.changes ?? 0) === 0) {
    return c.json({ message: 'Không tìm thấy mã bản quyền.' }, 404);
  }
  await c.env.DB.prepare(
    'INSERT INTO license_events (id, license_id, actor, event_type, details, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  )
    .bind(crypto.randomUUID(), id, actor, 'LICENSE_SOFT_DELETED', '{}', nowIso)
    .run();
  return c.json({ ok: true });
});

// Phục vụ giao diện Web Admin từ Cloudflare Assets
app.all('*', async (c) => {
  if (c.env.ASSETS) {
    return c.env.ASSETS.fetch(c.req.raw);
  }
  return c.text('Cartoon Studio License Worker', 200);
});

export default app;
