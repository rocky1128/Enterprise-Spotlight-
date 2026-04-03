-- Require a customer confirmation code before a rider can complete delivery.

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS delivery_proof_code TEXT,
  ADD COLUMN IF NOT EXISTS delivery_proof_verified_at TIMESTAMPTZ;

ALTER TABLE public.orders
  ALTER COLUMN delivery_proof_code
  SET DEFAULT LPAD((FLOOR(RANDOM() * 10000))::INT::TEXT, 4, '0');

UPDATE public.orders
SET delivery_proof_code = LPAD((FLOOR(RANDOM() * 10000))::INT::TEXT, 4, '0')
WHERE order_type <> 'in-person'
  AND delivery_proof_code IS NULL;

ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS orders_delivery_proof_code_format;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_delivery_proof_code_format
  CHECK (delivery_proof_code IS NULL OR delivery_proof_code ~ '^[0-9]{4}$');
