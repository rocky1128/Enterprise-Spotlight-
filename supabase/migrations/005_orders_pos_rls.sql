-- ============================================================
-- Allow the POS and rider app (both using the anon key) to
-- SELECT and UPDATE orders. Without this, upserts from the POS
-- (e.g. marking an order as "ready") are silently dropped by
-- Supabase RLS, so status changes never reach the customer site.
-- ============================================================

-- Drop existing policies first so this script is safe to re-run
DROP POLICY IF EXISTS "Allow anon order reads" ON public.orders;
DROP POLICY IF EXISTS "Allow anon order updates" ON public.orders;
DROP POLICY IF EXISTS "Allow anon order inserts" ON public.orders;

-- Allow anyone to read any order (POS, rider app, ordering site)
CREATE POLICY "Allow anon order reads"
  ON public.orders FOR SELECT
  USING (true);

-- Allow anyone to update any order (POS staff marking ready/paid,
-- rider app updating dispatch status)
CREATE POLICY "Allow anon order updates"
  ON public.orders FOR UPDATE
  USING (true)
  WITH CHECK (true);

-- Allow anyone to insert orders (guest checkout + POS new orders)
CREATE POLICY "Allow anon order inserts"
  ON public.orders FOR INSERT
  WITH CHECK (true);
