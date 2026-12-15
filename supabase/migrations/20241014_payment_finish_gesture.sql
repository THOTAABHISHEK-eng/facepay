-- Store the customer's preferred completion action for air-written payment amounts.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS payment_finish_gesture TEXT NOT NULL DEFAULT 'hold_still';

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_payment_finish_gesture_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_payment_finish_gesture_check
  CHECK (payment_finish_gesture IN ('thumbs_up', 'closed_fist', 'hold_still'));
