-- Cancellation and rescheduling rules. DRAFT: run once approved.
ALTER TABLE booking_settings ADD COLUMN IF NOT EXISTS cancel_cutoff_hours int DEFAULT 24;
ALTER TABLE booking_settings ADD COLUMN IF NOT EXISTS late_cancel_rule text DEFAULT 'fee_kept';        -- 'fee_kept' | 'free'
ALTER TABLE booking_settings ADD COLUMN IF NOT EXISTS reschedule_rule text DEFAULT 'free_before_cutoff'; -- 'always_free' | 'free_before_cutoff'
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS cancelled_at timestamptz;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS late_cancel boolean DEFAULT false;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS rescheduled_from text;
