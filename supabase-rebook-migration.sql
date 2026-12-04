-- Rebooking reminder after an online booking. DRAFT: run once approved.
ALTER TABLE studios ADD COLUMN IF NOT EXISTS rebook_enabled boolean DEFAULT true;
ALTER TABLE studios ADD COLUMN IF NOT EXISTS rebook_days int DEFAULT 30;
ALTER TABLE studios ADD COLUMN IF NOT EXISTS rebook_subject text;
ALTER TABLE studios ADD COLUMN IF NOT EXISTS rebook_body text;
-- Consent given by the client on the booking page (optional tick box)
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS client_marketing_ok boolean DEFAULT false;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS marketing_consent_at timestamptz;
-- Clients who unsubscribed from one studio's reminders
CREATE TABLE IF NOT EXISTS rebook_optouts (
  studio_id uuid REFERENCES studios(id) ON DELETE CASCADE,
  email text NOT NULL,
  created_at timestamptz DEFAULT now(),
  PRIMARY KEY (studio_id, email)
);
ALTER TABLE rebook_optouts ENABLE ROW LEVEL SECURITY;  -- no policies: only the server (service key) uses it
