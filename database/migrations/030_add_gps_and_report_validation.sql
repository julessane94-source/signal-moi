-- Validation cartographique et vérification des signalements.
ALTER TABLE signal_moi.signalements
  ADD COLUMN IF NOT EXISTS verification_status VARCHAR(20) NOT NULL DEFAULT 'en_attente',
  ADD COLUMN IF NOT EXISTS verification_note TEXT,
  ADD COLUMN IF NOT EXISTS verified_by UUID REFERENCES signal_moi.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;
-- Les signalements déjà présents sur la carte conservent leur visibilité.
UPDATE signal_moi.signalements
SET verification_status = 'confirme'
WHERE verification_status = 'en_attente' AND created_at < NOW();

CREATE INDEX IF NOT EXISTS idx_signalements_verification_status
  ON signal_moi.signalements(verification_status, created_at DESC);

CREATE TABLE IF NOT EXISTS signal_moi.signalement_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  signalement_id UUID NOT NULL REFERENCES signal_moi.signalements(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES signal_moi.users(id) ON DELETE SET NULL,
  decision VARCHAR(20) NOT NULL CHECK (decision IN ('confirme','infirme')),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_signalement_verifications_report
  ON signal_moi.signalement_verifications(signalement_id, created_at DESC);

ALTER TABLE signal_moi.health_facilities
  ADD COLUMN IF NOT EXISTS position_status VARCHAR(20) NOT NULL DEFAULT 'a_verifier',
  ADD COLUMN IF NOT EXISTS position_verified_by UUID REFERENCES signal_moi.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS position_verified_at TIMESTAMPTZ;
UPDATE signal_moi.health_facilities
SET position_status = 'validee'
WHERE is_published = TRUE AND position_status = 'a_verifier';
CREATE INDEX IF NOT EXISTS idx_health_facilities_position_status
  ON signal_moi.health_facilities(position_status, is_published);
