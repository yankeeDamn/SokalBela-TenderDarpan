-- TenderDarpan WB — Neon PostgreSQL schema. Safe to re-run.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE IF NOT EXISTS users (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name            TEXT NOT NULL,
  whatsapp_number      TEXT NOT NULL CHECK (whatsapp_number ~ '^91[6-9][0-9]{9}$'),
  email                TEXT NOT NULL CHECK (email = lower(email)),
  subscription_status  TEXT NOT NULL DEFAULT 'TRIAL'
                       CHECK (subscription_status IN ('TRIAL','ACTIVE','EXPIRED')),
  expires_at           TIMESTAMPTZ NOT NULL DEFAULT now() + INTERVAL '7 days',
  email_verified_at    TIMESTAMPTZ,
  whatsapp_verified_at TIMESTAMPTZ,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Only a VERIFIED contact is exclusive, so nobody can squat on another person's number or email.
CREATE UNIQUE INDEX IF NOT EXISTS users_verified_email_uq
  ON users (email) WHERE email_verified_at IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS users_verified_whatsapp_uq
  ON users (whatsapp_number) WHERE whatsapp_verified_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS user_preferences (
  user_id          UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  districts        TEXT[] NOT NULL DEFAULT '{}',
  categories       TEXT[] NOT NULL DEFAULT '{}',
  keywords         TEXT[] NOT NULL DEFAULT '{}',
  exclude_keywords TEXT[] NOT NULL DEFAULT '{}',
  whatsapp_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  email_enabled    BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS tenders (
  id              BIGSERIAL PRIMARY KEY,
  portal          TEXT NOT NULL CHECK (portal IN ('tenders.wb.gov.in','wbtenders.gov.in','bidplus.gem.gov.in')),
  tender_id       TEXT NOT NULL,
  reference_no    TEXT,
  title           TEXT NOT NULL,
  department      TEXT,
  district        TEXT,
  pincode         TEXT,
  consignee_city  TEXT,
  quantity        NUMERIC,
  category        TEXT NOT NULL DEFAULT 'Other',
  boq_summary     TEXT,
  estimated_value NUMERIC,
  emd_amount      NUMERIC,
  published_at    TIMESTAMPTZ,
  closing_at      TIMESTAMPTZ,
  is_corrigendum  BOOLEAN NOT NULL DEFAULT FALSE,
  source_url      TEXT NOT NULL,
  content_hash    TEXT NOT NULL,
  revised_at      TIMESTAMPTZ,          -- set only when a known tender materially changes
  detail_checked_at TIMESTAMPTZ,        -- when the scraper last opened the detail page / bid PDF
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  search_text     TEXT GENERATED ALWAYS AS (
    lower(title || ' ' || coalesce(department,'') || ' ' || coalesce(reference_no,'') || ' ' || tender_id)
  ) STORED
);
CREATE UNIQUE INDEX IF NOT EXISTS tenders_portal_tender_uq ON tenders (portal, tender_id);
CREATE INDEX IF NOT EXISTS tenders_search_trgm_idx ON tenders USING GIN (search_text gin_trgm_ops);
CREATE INDEX IF NOT EXISTS tenders_filter_idx  ON tenders (district, category, closing_at);
CREATE INDEX IF NOT EXISTS tenders_closing_idx ON tenders (closing_at);
CREATE INDEX IF NOT EXISTS tenders_created_idx ON tenders (created_at);
CREATE INDEX IF NOT EXISTS tenders_revised_idx ON tenders (revised_at) WHERE revised_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS payments (
  id          BIGSERIAL PRIMARY KEY,
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  cf_order_id TEXT NOT NULL UNIQUE,
  plan_code   TEXT NOT NULL CHECK (plan_code IN ('MONTHLY','ANNUAL')),
  amount_inr  NUMERIC(10,2) NOT NULL,
  status      TEXT NOT NULL DEFAULT 'CREATED' CHECK (status IN ('CREATED','PAID','FAILED')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS alert_logs (
  id           BIGSERIAL PRIMARY KEY,
  user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tender_id    BIGINT NOT NULL REFERENCES tenders(id) ON DELETE CASCADE,
  channel      TEXT NOT NULL CHECK (channel IN ('WHATSAPP','EMAIL')),
  content_hash TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','SENT')),
  sent_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, tender_id, channel, content_hash)
);

CREATE TABLE IF NOT EXISTS otp_codes (
  id          BIGSERIAL PRIMARY KEY,
  identifier  TEXT NOT NULL,
  channel     TEXT NOT NULL CHECK (channel IN ('WHATSAPP','EMAIL')),
  code_hash   TEXT NOT NULL,
  user_id     UUID REFERENCES users(id) ON DELETE CASCADE,  -- set when verifying a second contact
  signup      JSONB,
  ip          TEXT,
  attempts    INT NOT NULL DEFAULT 0,
  expires_at  TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS otp_identifier_idx ON otp_codes (identifier, created_at DESC);
CREATE INDEX IF NOT EXISTS otp_ip_idx ON otp_codes (ip, created_at DESC);

CREATE TABLE IF NOT EXISTS reminder_logs (
  id         BIGSERIAL PRIMARY KEY,
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL CHECK (kind IN ('EXPIRING','LAPSED')),
  expires_at TIMESTAMPTZ NOT NULL,   -- the pass end this reminder is about; paying starts a new cycle
  sent_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, kind, expires_at)
);

-- Phase H. Source attribution and evidence for each ingestion run.
ALTER TABLE tenders ADD COLUMN IF NOT EXISTS source_publisher TEXT;
CREATE TABLE IF NOT EXISTS ingestion_runs (
  id BIGSERIAL PRIMARY KEY,
  portal TEXT NOT NULL CHECK (portal IN ('tenders.wb.gov.in','wbtenders.gov.in','bidplus.gem.gov.in')),
  method TEXT NOT NULL CHECK (method IN ('scraper','publisher','manual')),
  status TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running','success','partial','failed','blocked')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ,
  operator_id UUID REFERENCES users(id) ON DELETE SET NULL,
  permission_ref TEXT,
  error TEXT
);
CREATE INDEX IF NOT EXISTS ingestion_runs_source_idx ON ingestion_runs (portal, method, started_at DESC);
CREATE TABLE IF NOT EXISTS ingestion_records (
  run_id BIGINT NOT NULL REFERENCES ingestion_runs(id),
  tender_pk BIGINT NOT NULL REFERENCES tenders(id),
  inserted BOOLEAN NOT NULL,
  source_url TEXT NOT NULL,
  publisher TEXT NOT NULL,
  evidence TEXT NOT NULL,
  verified_fields JSONB NOT NULL,
  checked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (run_id, tender_pk)
);
CREATE INDEX IF NOT EXISTS ingestion_records_tender_idx ON ingestion_records (tender_pk, checked_at DESC);
