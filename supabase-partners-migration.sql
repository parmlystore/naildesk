-- "Work with us" form entries. DRAFT: run once approved.
CREATE TABLE IF NOT EXISTS partner_enquiries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text NOT NULL,
  role text NOT NULL CHECK (role IN ('pilot','school','other')),
  message text,
  consent boolean NOT NULL DEFAULT false,
  created_at timestamptz DEFAULT now()
);
ALTER TABLE partner_enquiries ENABLE ROW LEVEL SECURITY;  -- no policies: server only
