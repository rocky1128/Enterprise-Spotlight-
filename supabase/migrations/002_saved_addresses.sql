-- ============================================================
-- Saved Addresses
-- Run in your Supabase SQL editor or via the Supabase CLI
-- ============================================================

CREATE TABLE IF NOT EXISTS public.saved_addresses (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  label       TEXT NOT NULL,
  address     TEXT NOT NULL,
  latitude    TEXT,
  longitude   TEXT,
  zone_id     TEXT,
  created_at  TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.saved_addresses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own saved addresses"
  ON public.saved_addresses FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own saved addresses"
  ON public.saved_addresses FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own saved addresses"
  ON public.saved_addresses FOR DELETE
  USING (auth.uid() = user_id);
