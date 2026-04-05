-- Drop the foreign key from customers.id -> auth.users.id
-- The ordering site manages its own customer auth (custom password hashing
-- in the customers table) and does not create Supabase Auth users on signup.
-- The FK constraint prevents new customer rows from being inserted.

ALTER TABLE public.customers
  DROP CONSTRAINT IF EXISTS customers_id_fkey;
