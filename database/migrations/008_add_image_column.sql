-- Colonne image complémentaire pour les signalements (schéma PostgreSQL explicite).
ALTER TABLE signal_moi.signalements
  ADD COLUMN IF NOT EXISTS image VARCHAR(500);

CREATE INDEX IF NOT EXISTS idx_signalements_image
  ON signal_moi.signalements(image);
