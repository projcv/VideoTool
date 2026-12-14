-- Cartoon Studio License Server — Cloudflare D1 (SQLite) Schema

CREATE TABLE IF NOT EXISTS licenses (
    id              TEXT PRIMARY KEY,
    key_hash        TEXT NOT NULL UNIQUE,
    product_code    TEXT NOT NULL DEFAULT 'CARTOON_STUDIO',
    customer_name   TEXT,
    customer_email  TEXT,
    order_ref       TEXT UNIQUE,
    plan            TEXT NOT NULL CHECK (plan IN ('TRIAL','WEEK','MONTH','YEAR','LIFETIME')),
    is_trial        INTEGER NOT NULL DEFAULT 0,
    status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','revoked')),
    duration_days   INTEGER,
    activate_by     TEXT,
    activated_at    TEXT,
    expires_at      TEXT,
    max_devices     INTEGER NOT NULL DEFAULT 1 CHECK (max_devices >= 1),
    features        TEXT NOT NULL DEFAULT '["ai-script","tts","video-render","export-mp4"]',
    daily_ai_quota  INTEGER NOT NULL DEFAULT 200 CHECK (daily_ai_quota >= 0),
    revoked_reason  TEXT,
    notes           TEXT,
    issued_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    deleted_at      TEXT,
    created_by      TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_licenses_email ON licenses (lower(customer_email)) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_licenses_status ON licenses (status) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS license_devices (
    id                  TEXT PRIMARY KEY,
    license_id          TEXT NOT NULL REFERENCES licenses(id),
    device_hash         TEXT NOT NULL,
    device_public_key   TEXT NOT NULL,
    fingerprint_version INTEGER NOT NULL DEFAULT 1,
    device_label        TEXT,
    app_version         TEXT,
    last_ip             TEXT,
    activated_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    last_seen_at        TEXT,
    deactivated_at      TEXT,
    UNIQUE (license_id, device_hash)
);

CREATE INDEX IF NOT EXISTS idx_license_devices_active
    ON license_devices (license_id)
    WHERE deactivated_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_license_devices_hash
    ON license_devices (device_hash);

CREATE TABLE IF NOT EXISTS license_events (
    id           TEXT PRIMARY KEY,
    license_id   TEXT,
    actor        TEXT NOT NULL,
    event_type   TEXT NOT NULL,
    details      TEXT,
    created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_license_events_license ON license_events (license_id, created_at DESC);

CREATE TABLE IF NOT EXISTS used_nonces (
    nonce_key  TEXT PRIMARY KEY,
    expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_used_nonces_exp ON used_nonces (expires_at);
