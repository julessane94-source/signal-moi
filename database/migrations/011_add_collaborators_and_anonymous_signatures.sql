-- Tables de prise en charge par les collaborateurs et signatures anonymes.
CREATE TABLE IF NOT EXISTS signal_moi.signatures_plaidoyers_anonymes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plaidoyer_id UUID NOT NULL REFERENCES signal_moi.plaidoyers(id) ON DELETE CASCADE,
  nom VARCHAR(100) NOT NULL,
  email VARCHAR(100) NOT NULL,
  date_signature TIMESTAMP WITH TIME ZONE DEFAULT now(),
  UNIQUE(plaidoyer_id, email)
);

CREATE INDEX IF NOT EXISTS idx_sig_plaid_anonymes_plaidoyer
  ON signal_moi.signatures_plaidoyers_anonymes(plaidoyer_id);
CREATE INDEX IF NOT EXISTS idx_sig_plaid_anonymes_email
  ON signal_moi.signatures_plaidoyers_anonymes(email);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'unique_plaidoyer_user'
      AND conrelid = 'signal_moi.signatures_plaidoyers'::regclass
  ) THEN
    ALTER TABLE signal_moi.signatures_plaidoyers
      ADD CONSTRAINT unique_plaidoyer_user UNIQUE(plaidoyer_id, user_id);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_sig_plaid_date
  ON signal_moi.signatures_plaidoyers(date_signature);
