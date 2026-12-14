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
