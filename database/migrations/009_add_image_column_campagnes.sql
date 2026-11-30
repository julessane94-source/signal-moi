-- Colonne image complémentaire pour les campagnes.
ALTER TABLE signal_moi.campagnes
  ADD COLUMN IF NOT EXISTS image VARCHAR(500);

CREATE INDEX IF NOT EXISTS idx_signal_moi_campagnes_image
  ON signal_moi.campagnes(image);
