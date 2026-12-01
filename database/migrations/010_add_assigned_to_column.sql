-- Colonnes d'affectation UUID pour les signalements.
-- La base Signal-moi neuve est initialisée sans anciennes valeurs VARCHAR à convertir.
-- ADD COLUMN IF NOT EXISTS et CREATE INDEX IF NOT EXISTS rendent la migration réexécutable.
ALTER TABLE signal_moi.signalements
  ADD COLUMN IF NOT EXISTS assigned_to UUID,
  ADD COLUMN IF NOT EXISTS transferred_from UUID;

CREATE INDEX IF NOT EXISTS idx_signalements_assigned_to
  ON signal_moi.signalements(assigned_to);

CREATE INDEX IF NOT EXISTS idx_signalements_transferred_from
  ON signal_moi.signalements(transferred_from);
