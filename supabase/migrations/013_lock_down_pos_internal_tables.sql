-- The POS now syncs through authenticated server routes, so these tables
-- no longer need any direct browser access.

ALTER TABLE IF EXISTS public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.inventory_resets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can read expenses" ON public.expenses;
DROP POLICY IF EXISTS "Anyone can create expenses" ON public.expenses;
DROP POLICY IF EXISTS "Anyone can update expenses" ON public.expenses;
DROP POLICY IF EXISTS "Anyone can delete expenses" ON public.expenses;

DROP POLICY IF EXISTS "Anyone can read inventory_resets" ON public.inventory_resets;
DROP POLICY IF EXISTS "Anyone can create inventory_resets" ON public.inventory_resets;
DROP POLICY IF EXISTS "Anyone can update inventory_resets" ON public.inventory_resets;
DROP POLICY IF EXISTS "Anyone can delete inventory_resets" ON public.inventory_resets;
