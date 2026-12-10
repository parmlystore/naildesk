-- Partner programme. DRAFT: run once approved. Server only (no RLS policies; the API uses the service key).
CREATE TABLE IF NOT EXISTS partners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text UNIQUE NOT NULL,
  name text NOT NULL,
  code text UNIQUE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','suspended')),
  agreed_version text,
  agreed_at timestamptz,
  bank_account_name text,
  bank_bsb text,
  bank_account_number text,
  created_at timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS partner_sales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES partners(id),
  studio_id uuid UNIQUE NOT NULL,
  tier text NOT NULL CHECK (tier IN ('basic','pro')),
  amount_cents integer NOT NULL,          -- plan price actually paid
  paid_at timestamptz NOT NULL,
  refunded_at timestamptz
);
CREATE TABLE IF NOT EXISTS partner_payouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES partners(id),
  amount_cents integer NOT NULL,
  status text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','paid')),
  requested_at timestamptz DEFAULT now(),
  paid_at timestamptz
);
ALTER TABLE partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE partner_sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE partner_payouts ENABLE ROW LEVEL SECURITY;
