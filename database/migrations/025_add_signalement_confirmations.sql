-- Confirmation communautaire des signalements publics.
-- Un citoyen peut confirmer qu'un problème est toujours présent ou indiquer
-- qu'il semble avoir disparu. Cette contribution n'est pas une validation officielle.
CREATE TABLE IF NOT EXISTS signal_moi.signalement_confirmations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  signalement_id UUID NOT NULL REFERENCES signal_moi.signalements(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES signal_moi.users(id) ON DELETE CASCADE,
  confirmation VARCHAR(24) NOT NULL CHECK (confirmation IN ('toujours_present', 'semble_resolu')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_signalement_confirmation_user UNIQUE (signalement_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_signalement_confirmations_case
  ON signal_moi.signalement_confirmations(signalement_id);

CREATE INDEX IF NOT EXISTS idx_signalement_confirmations_updated
  ON signal_moi.signalement_confirmations(updated_at DESC);
