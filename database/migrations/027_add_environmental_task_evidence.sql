-- Signal-Moi Vert: preuves photo/document et localisation des résultats de mission.
ALTER TABLE signal_moi.environmental_tasks
  ADD COLUMN IF NOT EXISTS result_latitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS result_longitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS validation_comment TEXT;

CREATE TABLE IF NOT EXISTS signal_moi.environmental_task_evidence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES signal_moi.environmental_tasks(id) ON DELETE CASCADE,
  uploaded_by UUID NOT NULL REFERENCES signal_moi.users(id) ON DELETE RESTRICT,
  evidence_type VARCHAR(16) NOT NULL CHECK (evidence_type IN ('avant','apres','autre')),
  file_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(80) NOT NULL,
  file_size INTEGER NOT NULL CHECK (file_size > 0 AND file_size <= 5242880),
  file_data BYTEA NOT NULL,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK ((latitude IS NULL AND longitude IS NULL) OR
         (latitude IS NOT NULL AND longitude IS NOT NULL AND
          latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180))
);
CREATE INDEX IF NOT EXISTS idx_environmental_task_evidence_task
  ON signal_moi.environmental_task_evidence(task_id, created_at);
