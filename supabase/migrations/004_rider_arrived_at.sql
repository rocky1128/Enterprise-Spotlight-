-- Add arrived_at timestamp to rider_assignments
-- Tracks when a rider arrives at the restaurant before picking up

ALTER TABLE public.rider_assignments
  ADD COLUMN IF NOT EXISTS arrived_at TIMESTAMPTZ;
