-- Store extra feedback when customers leave low food or rider ratings.

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS food_feedback_reasons TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS food_feedback_note TEXT,
  ADD COLUMN IF NOT EXISTS rider_feedback_reasons TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS rider_feedback_note TEXT;
