-- Rebooking reminder: one email about a month after a client is added.
-- DRAFT. Run in the Supabase SQL editor once approved.
ALTER TABLE studios ADD COLUMN IF NOT EXISTS rebook_enabled boolean DEFAULT true;
ALTER TABLE studios ADD COLUMN IF NOT EXISTS rebook_subject text;
ALTER TABLE studios ADD COLUMN IF NOT EXISTS rebook_body text;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS rebook_sent_at timestamptz;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS rebook_optout boolean DEFAULT false;
CREATE INDEX IF NOT EXISTS idx_clients_rebook ON clients (created_at) WHERE rebook_sent_at IS NULL;
