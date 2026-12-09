-- Signal-Moi Vert: missions synchronisées et abonnements/alertes climatiques.
CREATE TABLE IF NOT EXISTS signal_moi.environmental_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(180) NOT NULL,
  description TEXT,
  commune VARCHAR(120) NOT NULL,
  locality VARCHAR(180),
  priority VARCHAR(16) NOT NULL DEFAULT 'normale' CHECK (priority IN ('basse','normale','haute','urgente')),
  status VARCHAR(24) NOT NULL DEFAULT 'a_faire' CHECK (status IN ('a_faire','en_cours','soumise','validee','a_reprendre','annulee')),
  assigned_to UUID NOT NULL REFERENCES signal_moi.users(id) ON DELETE RESTRICT,
  created_by UUID NOT NULL REFERENCES signal_moi.users(id) ON DELETE RESTRICT,
  due_at TIMESTAMPTZ,
  result_summary TEXT,
  submitted_at TIMESTAMPTZ,
  validated_by UUID REFERENCES signal_moi.users(id) ON DELETE SET NULL,
  validated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_environmental_tasks_assignee ON signal_moi.environmental_tasks(assigned_to, status, due_at);
CREATE INDEX IF NOT EXISTS idx_environmental_tasks_commune ON signal_moi.environmental_tasks(LOWER(commune), status, created_at DESC);
CREATE TABLE IF NOT EXISTS signal_moi.environmental_task_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES signal_moi.environmental_tasks(id) ON DELETE CASCADE,
  actor_id UUID NOT NULL REFERENCES signal_moi.users(id) ON DELETE RESTRICT,
  previous_status VARCHAR(24),
  new_status VARCHAR(24) NOT NULL,
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_environmental_task_events_task ON signal_moi.environmental_task_events(task_id, created_at);
CREATE TABLE IF NOT EXISTS signal_moi.environmental_climate_subscriptions (
  user_id UUID NOT NULL REFERENCES signal_moi.users(id) ON DELETE CASCADE,
  commune VARCHAR(120) NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, commune)
);
CREATE TABLE IF NOT EXISTS signal_moi.environmental_climate_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  commune VARCHAR(120) NOT NULL,
  alert_code VARCHAR(40) NOT NULL,
  level VARCHAR(16) NOT NULL,
  title VARCHAR(180) NOT NULL,
  message TEXT NOT NULL,
  forecast_date DATE NOT NULL,
  source VARCHAR(80) NOT NULL DEFAULT 'Open-Meteo',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_environmental_climate_alerts_dedupe ON signal_moi.environmental_climate_alerts(LOWER(commune), alert_code, forecast_date);
CREATE INDEX IF NOT EXISTS idx_environmental_climate_alerts_date ON signal_moi.environmental_climate_alerts(forecast_date DESC, commune);

CREATE UNIQUE INDEX IF NOT EXISTS uq_climate_notification_delivery ON signal_moi.notifications(user_id, reference_id) WHERE type = 'climat' AND reference_id IS NOT NULL;
