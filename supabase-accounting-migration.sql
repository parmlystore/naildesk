-- ===============================================================
-- NAILDESK - ACCOUNTING ADD-ON MIGRATION
-- Run in Supabase SQL Editor > New Query > Run (once).
-- Needs: the base schema (naildesk-supabase-schema.sql) already applied.
-- IMPORTANT: in Supabase > Authentication > Providers > Email, keep
-- "Confirm email" ON. The admin console trusts the confirmed login email.
-- ===============================================================

-- -- 1. studios: add-on flag, payment date, discount end ----------
ALTER TABLE studios
  ADD COLUMN IF NOT EXISTS accounting_addon         BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS paid_at                  TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS accounting_discount_ends DATE;

-- -- 2. Admin check (Leona's login email) -------------------------
CREATE OR REPLACE FUNCTION is_parmly_admin()
RETURNS BOOLEAN AS $$
  SELECT COALESCE(auth.jwt() ->> 'email', '') = 'account@ollieconsult.com';
$$ LANGUAGE SQL STABLE SECURITY DEFINER;

-- -- 3. Consent records (terms + marketing). Insert-only. ---------
CREATE TABLE IF NOT EXISTS consents (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  studio_id   UUID REFERENCES studios(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL CHECK (kind IN ('terms','marketing')),
  granted     BOOLEAN NOT NULL,
  version     TEXT NOT NULL,
  user_agent  TEXT,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- -- 4. Monthly accounting periods --------------------------------
CREATE TABLE IF NOT EXISTS accounting_periods (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  studio_id      UUID REFERENCES studios(id) ON DELETE CASCADE,
  month          DATE NOT NULL,  -- first day of the STATEMENT month
  status         TEXT NOT NULL DEFAULT 'due'
                 CHECK (status IN ('due','received','in_progress','done')),
  uploaded_at    TIMESTAMPTZ,
  completed_at   TIMESTAMPTZ,
  delete_after   DATE,
  files_deleted  BOOLEAN DEFAULT FALSE,
  created_at     TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (studio_id, month)
);

CREATE TABLE IF NOT EXISTS accounting_files (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  studio_id   UUID REFERENCES studios(id) ON DELETE CASCADE,
  period_id   UUID REFERENCES accounting_periods(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL CHECK (kind IN ('statement','result')),
  path        TEXT NOT NULL,
  filename    TEXT NOT NULL,
  size_bytes  BIGINT,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS accounting_messages (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  studio_id        UUID REFERENCES studios(id) ON DELETE CASCADE,
  sender           TEXT NOT NULL CHECK (sender IN ('client','admin','system')),
  body             TEXT NOT NULL CHECK (char_length(body) <= 4000),
  read_by_client   BOOLEAN DEFAULT FALSE,
  read_by_admin    BOOLEAN DEFAULT FALSE,
  created_at       TIMESTAMPTZ DEFAULT NOW()
);

-- Dedupes automatic emails (reminders, discount notices)
CREATE TABLE IF NOT EXISTS notices_sent (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  studio_id  UUID REFERENCES studios(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL,
  ref        TEXT NOT NULL,
  sent_at    TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (studio_id, kind, ref)
);

CREATE INDEX IF NOT EXISTS idx_acc_periods_studio ON accounting_periods(studio_id, month);
CREATE INDEX IF NOT EXISTS idx_acc_files_period ON accounting_files(period_id);
CREATE INDEX IF NOT EXISTS idx_acc_msgs_studio ON accounting_messages(studio_id, created_at);

-- -- 5. Row level security ----------------------------------------
ALTER TABLE consents             ENABLE ROW LEVEL SECURITY;
ALTER TABLE accounting_periods   ENABLE ROW LEVEL SECURITY;
ALTER TABLE accounting_files     ENABLE ROW LEVEL SECURITY;
ALTER TABLE accounting_messages  ENABLE ROW LEVEL SECURITY;
ALTER TABLE notices_sent         ENABLE ROW LEVEL SECURITY;

-- consents: owner can add and read their own; admin can read all
CREATE POLICY consents_owner_insert ON consents FOR INSERT
  WITH CHECK (studio_id = get_my_studio_id());
CREATE POLICY consents_owner_select ON consents FOR SELECT
  USING (studio_id = get_my_studio_id() OR is_parmly_admin());

-- periods: owner reads; owner may create/update only before it is in progress
CREATE POLICY periods_owner_select ON accounting_periods FOR SELECT
  USING (studio_id = get_my_studio_id());
CREATE POLICY periods_owner_insert ON accounting_periods FOR INSERT
  WITH CHECK (studio_id = get_my_studio_id() AND status IN ('due','received'));
CREATE POLICY periods_owner_update ON accounting_periods FOR UPDATE
  USING (studio_id = get_my_studio_id() AND status IN ('due','received'))
  WITH CHECK (studio_id = get_my_studio_id() AND status IN ('due','received'));
CREATE POLICY periods_admin_all ON accounting_periods FOR ALL
  USING (is_parmly_admin()) WITH CHECK (is_parmly_admin());

-- files: owner reads all of theirs, adds statements only; admin all
CREATE POLICY files_owner_select ON accounting_files FOR SELECT
  USING (studio_id = get_my_studio_id());
CREATE POLICY files_owner_insert ON accounting_files FOR INSERT
  WITH CHECK (studio_id = get_my_studio_id() AND kind = 'statement');
CREATE POLICY files_admin_all ON accounting_files FOR ALL
  USING (is_parmly_admin()) WITH CHECK (is_parmly_admin());

-- messages: owner reads theirs and writes as 'client'; admin all
CREATE POLICY msgs_owner_select ON accounting_messages FOR SELECT
  USING (studio_id = get_my_studio_id());
CREATE POLICY msgs_owner_insert ON accounting_messages FOR INSERT
  WITH CHECK (studio_id = get_my_studio_id() AND sender = 'client');
CREATE POLICY msgs_admin_all ON accounting_messages FOR ALL
  USING (is_parmly_admin()) WITH CHECK (is_parmly_admin());

-- notices_sent: admin read only (the cron job uses the service key)
CREATE POLICY notices_admin_select ON notices_sent FOR SELECT
  USING (is_parmly_admin());

-- Owner marks admin/system replies as read (no UPDATE policy on the table)
CREATE OR REPLACE FUNCTION mark_accounting_read()
RETURNS VOID AS $$
  UPDATE accounting_messages
     SET read_by_client = TRUE
   WHERE studio_id = get_my_studio_id() AND sender <> 'client';
$$ LANGUAGE SQL SECURITY DEFINER;

-- -- 6. Private storage bucket for statements and results ---------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'accounting', 'accounting', FALSE, 10485760,
  ARRAY['text/csv','application/vnd.ms-excel','application/pdf','text/plain',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']
)
ON CONFLICT (id) DO NOTHING;

-- Files live under "<studio_id>/..."; owner only touches their own folder.
CREATE POLICY acc_storage_owner_insert ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'accounting'
              AND (storage.foldername(name))[1] = get_my_studio_id()::text);
CREATE POLICY acc_storage_owner_select ON storage.objects FOR SELECT
  USING (bucket_id = 'accounting'
         AND (storage.foldername(name))[1] = get_my_studio_id()::text);
CREATE POLICY acc_storage_admin_all ON storage.objects FOR ALL
  USING (bucket_id = 'accounting' AND is_parmly_admin())
  WITH CHECK (bucket_id = 'accounting' AND is_parmly_admin());

-- -- 7. Admin can see and edit all studios (for the console) ------
CREATE POLICY studios_admin_select ON studios FOR SELECT USING (is_parmly_admin());
CREATE POLICY studios_admin_update ON studios FOR UPDATE
  USING (is_parmly_admin()) WITH CHECK (is_parmly_admin());

-- -- 8. Marketing list: unsubscribe + who consented ---------------
ALTER TABLE studios ADD COLUMN IF NOT EXISTS marketing_unsubscribed BOOLEAN DEFAULT FALSE;
-- Latest marketing answer per studio (view for the mailing list)
CREATE OR REPLACE VIEW marketing_list WITH (security_invoker = true) AS
SELECT DISTINCT ON (c.studio_id) c.studio_id, s.owner_email, s.name, c.granted, c.created_at
FROM consents c JOIN studios s ON s.id = c.studio_id
WHERE c.kind = 'marketing'
ORDER BY c.studio_id, c.created_at DESC;
REVOKE ALL ON marketing_list FROM anon, authenticated;
