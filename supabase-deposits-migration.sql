-- Deposits phase 1. DRAFT: run once approved.
ALTER TABLE services ADD COLUMN IF NOT EXISTS deposit_info text;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS deposit_paid boolean DEFAULT false;
