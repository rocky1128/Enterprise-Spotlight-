-- ============================================================
-- Rider App
-- Run in your Supabase SQL editor
-- ============================================================

-- riders: delivery staff who accept and complete orders
CREATE TABLE IF NOT EXISTS public.riders (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name       TEXT NOT NULL,
  phone      TEXT UNIQUE NOT NULL,
  pin        TEXT NOT NULL,       -- 4-digit PIN (plain text — internal staff app)
  is_active  BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.riders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read riders"
  ON public.riders FOR SELECT USING (true);

CREATE POLICY "Anyone can register as rider"
  ON public.riders FOR INSERT WITH CHECK (true);

-- rider_assignments: tracks which rider claimed which order
CREATE TABLE IF NOT EXISTS public.rider_assignments (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id     TEXT NOT NULL UNIQUE,  -- one active rider per order
  rider_id     UUID NOT NULL REFERENCES public.riders(id) ON DELETE CASCADE,
  status       TEXT NOT NULL DEFAULT 'accepted',  -- accepted | picked_up | delivered
  assigned_at  TIMESTAMPTZ DEFAULT now(),
  picked_up_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ
);

ALTER TABLE public.rider_assignments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read rider_assignments"
  ON public.rider_assignments FOR SELECT USING (true);

CREATE POLICY "Anyone can create rider_assignments"
  ON public.rider_assignments FOR INSERT WITH CHECK (true);

CREATE POLICY "Anyone can update rider_assignments"
  ON public.rider_assignments FOR UPDATE USING (true);

-- ============================================================
-- Orders table: allow the rider app (anon key) to SELECT and
-- UPDATE delivery order status. Only run these if your orders
-- table has RLS enabled without an existing permissive policy.
-- ============================================================

-- CREATE POLICY "Allow reading orders for rider app"
--   ON public.orders FOR SELECT USING (true);

-- CREATE POLICY "Allow delivery order status updates"
--   ON public.orders FOR UPDATE USING (true);
