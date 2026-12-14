-- Cartoon Studio License Server — PostgreSQL Schema (v2)
-- Yêu cầu: PostgreSQL >= 14 với extension pgcrypto (gen_random_uuid)

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS licenses (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    key_hash        CHAR(64) NOT NULL UNIQUE,
    product_code    VARCHAR(64) NOT NULL DEFAULT 'CARTOON_STUDIO',
    customer_name   VARCHAR(200),
    customer_email  VARCHAR(320),
    order_ref       VARCHAR(100) UNIQUE,
    plan            VARCHAR(20) NOT NULL
                    CHECK (plan IN ('TRIAL','WEEK','MONTH','YEAR','LIFETIME')),
    is_trial        BOOLEAN NOT NULL DEFAULT FALSE,
    status          VARCHAR(20) NOT NULL DEFAULT 'active'
                    CHECK (status IN ('active','suspended','revoked')),
    duration_days   INTEGER,                       -- NULL = lifetime
    activate_by     TIMESTAMPTZ,                   -- hạn chót phải kích hoạt
    activated_at    TIMESTAMPTZ,                   -- đặt ở lần kích hoạt đầu tiên
    expires_at      TIMESTAMPTZ,                   -- = activated_at + duration_days
    max_devices     INTEGER NOT NULL DEFAULT 1 CHECK (max_devices >= 1),
    features        JSONB NOT NULL DEFAULT '["ai-script","tts","video-render","export-mp4"]',
    daily_ai_quota  INTEGER NOT NULL DEFAULT 200 CHECK (daily_ai_quota >= 0),
    revoked_reason  TEXT,
    notes           TEXT,
    issued_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at      TIMESTAMPTZ,
    created_by      UUID NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_licenses_email ON licenses (lower(customer_email)) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_licenses_status ON licenses (status) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS license_devices (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    license_id          UUID NOT NULL REFERENCES licenses(id),
    device_hash         CHAR(64) NOT NULL,
    device_public_key   TEXT NOT NULL,             -- Ed25519 SPKI DER base64
    fingerprint_version SMALLINT NOT NULL DEFAULT 1,
    device_label        VARCHAR(200),
    app_version         VARCHAR(32),
    last_ip             INET,
    activated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_seen_at        TIMESTAMPTZ,
    deactivated_at      TIMESTAMPTZ,
    UNIQUE (license_id, device_hash)
);

CREATE INDEX IF NOT EXISTS idx_license_devices_active
    ON license_devices (license_id)
    WHERE deactivated_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_license_devices_trial_hash
    ON license_devices (device_hash);

-- Bảng nhật ký chỉ cho phép ghi thêm (append-only)
-- Trong production, chạy thêm: REVOKE UPDATE, DELETE ON license_events FROM <app_role>;
CREATE TABLE IF NOT EXISTS license_events (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    license_id   UUID,
    actor        VARCHAR(100) NOT NULL,
    event_type   VARCHAR(50) NOT NULL,
    details      JSONB,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_license_events_license ON license_events (license_id, created_at DESC);

CREATE TABLE IF NOT EXISTS admin_users (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email         VARCHAR(320) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,                    -- Argon2id
    role          VARCHAR(20) NOT NULL CHECK (role IN ('owner','support','readonly')),
    mfa_secret    TEXT,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ai_usage (
    license_id UUID NOT NULL REFERENCES licenses(id),
    day        DATE NOT NULL,
    requests   INTEGER NOT NULL DEFAULT 0,
    tokens     BIGINT NOT NULL DEFAULT 0,
    PRIMARY KEY (license_id, day)
);
