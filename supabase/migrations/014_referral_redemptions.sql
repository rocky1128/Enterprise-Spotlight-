-- Track referral bonus applications so each paid order can award points at most once.
-- This closes replay abuse against /api/referral action=apply.

CREATE TABLE IF NOT EXISTS public.referral_redemptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id TEXT NOT NULL UNIQUE,
  referred_customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  referrer_customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  referral_code TEXT NOT NULL,
  bonus_points INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_referral_redemptions_referrer
  ON public.referral_redemptions(referrer_customer_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_referral_redemptions_referred
  ON public.referral_redemptions(referred_customer_id, created_at DESC);

ALTER TABLE public.referral_redemptions ENABLE ROW LEVEL SECURITY;
