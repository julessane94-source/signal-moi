CREATE TABLE IF NOT EXISTS signal_moi.women_election_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_code VARCHAR(24) NOT NULL UNIQUE,
  category VARCHAR(60) NOT NULL CHECK (category IN (
    'achat_voix','intimidation','violence','entrave_participation',
    'acces_bureau_vote','desinformation','pression','autre'
  )),
  commune VARCHAR(120) NOT NULL,
  location_description VARCHAR(300),
  incident_date DATE,
  details_ciphertext TEXT NOT NULL,
  reporter_user_id UUID REFERENCES signal_moi.users(id) ON DELETE SET NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'recu' CHECK (status IN ('recu','verification','confirme','non_confirme','transmis','clos')),
  review_note TEXT,
  reviewed_by UUID REFERENCES signal_moi.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_women_election_reports_status
  ON signal_moi.women_election_reports(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_women_election_reports_commune
  ON signal_moi.women_election_reports(commune, created_at DESC);

-- Journal non public des accès et actions sur les signalements électoraux.
CREATE TABLE IF NOT EXISTS signal_moi.women_election_report_audit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID REFERENCES signal_moi.women_election_reports(id) ON DELETE SET NULL,
  actor_user_id UUID REFERENCES signal_moi.users(id) ON DELETE SET NULL,
  action VARCHAR(50) NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_women_election_audit_report
  ON signal_moi.women_election_report_audit(report_id, created_at DESC);
