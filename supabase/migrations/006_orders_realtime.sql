-- ============================================================
-- Enable Supabase Realtime on the orders and rider_assignments tables.
-- Without this, postgres_changes subscriptions in the POS and customer
-- tracking page receive no events, so live status updates never fire.
-- The apps fall back to polling only (every 5s on the customer page).
-- ============================================================

ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
ALTER PUBLICATION supabase_realtime ADD TABLE public.rider_assignments;
