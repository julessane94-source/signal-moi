-- Renforce les jetons de réinitialisation en conservant les correspondances utilisateur.
-- Cette migration reste manuelle : elle vérifie les correspondances avant toute conversion.
BEGIN;

CREATE TABLE IF NOT EXISTS signal_moi.password_reset_tokens (
  id SERIAL PRIMARY KEY,
  user_id UUID NOT NULL,
  email VARCHAR(255) NOT NULL,
  code VARCHAR(64) NOT NULL,
  code_hash TEXT,
  expires_at TIMESTAMP NOT NULL,
  used BOOLEAN DEFAULT false,
  created_at TIMESTAMP DEFAULT NOW()
);

ALTER TABLE signal_moi.password_reset_tokens
  ADD COLUMN IF NOT EXISTS code_hash TEXT;

DO $$
DECLARE
  user_id_type TEXT;
  unmatched_count BIGINT;
BEGIN
  SELECT data_type INTO user_id_type
  FROM information_schema.columns
  WHERE table_schema = 'signal_moi'
    AND table_name = 'password_reset_tokens'
    AND column_name = 'user_id';

  IF user_id_type IS DISTINCT FROM 'uuid' THEN
    ALTER TABLE signal_moi.password_reset_tokens
      ADD COLUMN IF NOT EXISTS user_id_uuid UUID;

    UPDATE signal_moi.password_reset_tokens t
    SET user_id_uuid = u.id
    FROM signal_moi.users u
    WHERE LOWER(u.email) = LOWER(t.email);

    SELECT COUNT(*) INTO unmatched_count
    FROM signal_moi.password_reset_tokens
    WHERE user_id_uuid IS NULL;

    IF unmatched_count > 0 THEN
      RAISE EXCEPTION
        'Migration interrompue : % jeton(s) ne correspondent à aucun utilisateur via email. Aucune colonne existante n''a été supprimée.',
        unmatched_count;
    END IF;

    ALTER TABLE signal_moi.password_reset_tokens
      DROP COLUMN user_id;
    ALTER TABLE signal_moi.password_reset_tokens
      RENAME COLUMN user_id_uuid TO user_id;
    ALTER TABLE signal_moi.password_reset_tokens
      ALTER COLUMN user_id SET NOT NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_reset_email
  ON signal_moi.password_reset_tokens(email);
CREATE INDEX IF NOT EXISTS idx_reset_active
  ON signal_moi.password_reset_tokens(email, expires_at)
  WHERE used = false;

COMMIT;
