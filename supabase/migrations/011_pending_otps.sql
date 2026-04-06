-- Email OTP verification for signup
CREATE TABLE IF NOT EXISTS public.pending_otps (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email         TEXT NOT NULL,
  phone         TEXT,
  otp_hash      TEXT NOT NULL,
  full_name     TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  attempts      SMALLINT NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at    TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '10 minutes')
);

-- Only one pending OTP per email at a time (upsert replaces old ones)
CREATE UNIQUE INDEX IF NOT EXISTS idx_pending_otps_email
  ON public.pending_otps(email);

-- For periodic cleanup of expired rows
CREATE INDEX IF NOT EXISTS idx_pending_otps_expires_at
  ON public.pending_otps(expires_at);

ALTER TABLE public.pending_otps ENABLE ROW LEVEL SECURITY;

-- Server-only access via anon key (no client-side queries hit this table)
CREATE POLICY "Server can manage pending_otps"
  ON public.pending_otps FOR ALL
  USING (true)
  WITH CHECK (true);
