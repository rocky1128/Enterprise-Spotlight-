-- ============================================================
-- Komis POS Feature Migrations
-- Run these in your Supabase SQL editor or via the Supabase CLI
-- ============================================================

-- ============================================================
-- 1. Enable real-time on the POS inventory table
--    The ordering website reads ingredient stock levels from this
--    table to derive which menu items are sold out.
-- ============================================================

-- Allow anyone to read inventory (ordering site needs current_stock)
ALTER TABLE public.inventory ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read inventory"
  ON public.inventory FOR SELECT
  USING (true);

-- Enable real-time so the ordering website gets live updates
ALTER PUBLICATION supabase_realtime ADD TABLE public.inventory;

-- ============================================================
-- 2. loyalty_points — track customer loyalty balances
-- ============================================================
CREATE TABLE IF NOT EXISTS public.loyalty_points (
  customer_id     UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  points_balance  INTEGER NOT NULL DEFAULT 0,
  lifetime_points INTEGER NOT NULL DEFAULT 0,
  updated_at      TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.loyalty_points ENABLE ROW LEVEL SECURITY;

-- Customers can only read/write their own points
CREATE POLICY "Customers can read own loyalty points"
  ON public.loyalty_points FOR SELECT
  USING (auth.uid() = customer_id);

CREATE POLICY "Customers can upsert own loyalty points"
  ON public.loyalty_points FOR INSERT
  WITH CHECK (auth.uid() = customer_id);

CREATE POLICY "Customers can update own loyalty points"
  ON public.loyalty_points FOR UPDATE
  USING (auth.uid() = customer_id);

-- ============================================================
-- 3. Add referral_code column to customers table
-- ============================================================
ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS referral_code TEXT UNIQUE;

-- Index for fast referral code lookups
CREATE INDEX IF NOT EXISTS idx_customers_referral_code
  ON public.customers(referral_code);

-- ============================================================
-- 4. Allow anonymous (guest) order inserts
-- Run this ONLY if you want guest checkout to work.
-- Alternatively, use a service role key in your API.
-- ============================================================
-- IMPORTANT: Only run this if your orders table already has
-- a permissive policy or you understand the security implications.

-- If the orders table doesn't yet have an anon insert policy,
-- you can add one (replace 'orders' with your actual table name):
-- CREATE POLICY "Allow guest order inserts"
--   ON public.orders FOR INSERT
--   WITH CHECK (true);

-- OR: Use SUPABASE_SERVICE_ROLE_KEY in your .env.local and update
-- the server-supabase.js to use the service role for guest orders.

-- ============================================================
-- NOTES
-- ============================================================
-- Google OAuth: Enable in Supabase Dashboard → Authentication → Providers
-- Dark mode: No database changes needed (client-side localStorage)
-- Guest checkout: Requires the orders table to allow anonymous inserts
--   (or use SUPABASE_SERVICE_ROLE_KEY — see above)
