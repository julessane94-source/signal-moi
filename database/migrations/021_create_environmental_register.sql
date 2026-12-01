-- Registre environnemental indépendant du circuit des signalements citoyens/Police.
CREATE TABLE IF NOT EXISTS signal_moi.environmental_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by UUID NOT NULL REFERENCES signal_moi.users(id) ON DELETE RESTRICT,
  client_request_id UUID,
  title VARCHAR(180) NOT NULL,
  description TEXT NOT NULL,
  category VARCHAR(40) NOT NULL,
  commune VARCHAR(120) NOT NULL,
  locality VARCHAR(180),
  latitude NUMERIC(10,8),
  longitude NUMERIC(11,8),
  status VARCHAR(32) NOT NULL DEFAULT 'nouveau'
    CHECK (status IN ('nouveau','en_verification','confirme','transmis','en_cours','resolu','rejete')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT environmental_report_client_request_unique UNIQUE (created_by, client_request_id),
  CONSTRAINT environmental_report_coordinates_pair CHECK (
    (latitude IS NULL AND longitude IS NULL) OR
    (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180)
  )
);
CREATE INDEX IF NOT EXISTS idx_environmental_reports_status_created
  ON signal_moi.environmental_reports(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_environmental_reports_commune_created
  ON signal_moi.environmental_reports(commune, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_environmental_reports_creator
  ON signal_moi.environmental_reports(created_by, created_at DESC);

CREATE TABLE IF NOT EXISTS signal_moi.environmental_report_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES signal_moi.environmental_reports(id) ON DELETE CASCADE,
  actor_id UUID NOT NULL REFERENCES signal_moi.users(id) ON DELETE RESTRICT,
  previous_status VARCHAR(32),
  new_status VARCHAR(32) NOT NULL,
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_environmental_report_events_report
  ON signal_moi.environmental_report_events(report_id, created_at DESC);
