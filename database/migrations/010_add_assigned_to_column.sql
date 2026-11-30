-- Identifiants d'affectation cohérents avec users.id (UUID PostgreSQL).
ALTER TABLE signal_moi.signalements
  ADD COLUMN IF NOT EXISTS assigned_to UUID,
  ADD COLUMN IF NOT EXISTS transferred_from UUID;

CREATE INDEX IF NOT EXISTS idx_signalements_assigned_to
  ON signal_moi.signalements(assigned_to);
CREATE INDEX IF NOT EXISTS idx_signalements_transferred_from
  ON signal_moi.signalements(transferred_from);
