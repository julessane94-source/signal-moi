-- Trace la version des conditions générales acceptée lors de la création du compte.
-- À exécuter sur la base de production avant de déployer le code qui écrit ces colonnes.
BEGIN;
ALTER TABLE signal_moi.users
  ADD COLUMN IF NOT EXISTS terms_accepted_version VARCHAR(32),
  ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ;
COMMIT;
