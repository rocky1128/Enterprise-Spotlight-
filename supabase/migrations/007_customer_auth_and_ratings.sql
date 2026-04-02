-- Add password auth and customer ratings to the ordering flow.

ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS password_hash TEXT;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS food_rating SMALLINT,
  ADD COLUMN IF NOT EXISTS rider_rating SMALLINT,
  ADD COLUMN IF NOT EXISTS rated_at TIMESTAMPTZ;

ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS orders_food_rating_range;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_food_rating_range
  CHECK (food_rating IS NULL OR food_rating BETWEEN 1 AND 5);

ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS orders_rider_rating_range;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_rider_rating_range
  CHECK (rider_rating IS NULL OR rider_rating BETWEEN 1 AND 5);
