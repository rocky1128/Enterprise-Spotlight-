-- Lock down sensitive tables now that the app uses server-side Supabase access.

ALTER TABLE public.pending_otps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.riders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rider_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Server can manage pending_otps" ON public.pending_otps;

DROP POLICY IF EXISTS "Anyone can read riders" ON public.riders;
DROP POLICY IF EXISTS "Anyone can register as rider" ON public.riders;

DROP POLICY IF EXISTS "Anyone can read rider_assignments" ON public.rider_assignments;
DROP POLICY IF EXISTS "Anyone can create rider_assignments" ON public.rider_assignments;
DROP POLICY IF EXISTS "Anyone can update rider_assignments" ON public.rider_assignments;

DROP POLICY IF EXISTS "Allow anon order reads" ON public.orders;
DROP POLICY IF EXISTS "Allow anon order updates" ON public.orders;
DROP POLICY IF EXISTS "Allow anon order inserts" ON public.orders;
