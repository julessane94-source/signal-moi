-- Identifiants d'affectation cohérents avec users.id (UUID PostgreSQL).
ALTER TABLE signal_moi.signalements
  ADD COLUMN IF NOT EXISTS assigned_to UUID,
  ADD COLUMN IF NOT EXISTS transferred_from UUID;

-- Certaines anciennes installations ont créé ces colonnes en VARCHAR(36).
-- Convertir uniquement si toutes les valeurs sont des UUID valides : sinon,
-- interrompre la migration sans toucher aux données existantes.
DO $$
DECLARE
  assigned_type TEXT;
  transferred_type TEXT;
  invalid_count BIGINT;
BEGIN
  SELECT data_type INTO assigned_type
  FROM information_schema.columns
  WHERE table_schema = 'signal_moi' AND table_name = 'signalements'
    AND column_name = 'assigned_to';

  SELECT data_type INTO transferred_type
  FROM information_schema.columns
  WHERE table_schema = 'signal_moi' AND table_name = 'signalements'
    AND column_name = 'transferred_from';

  IF assigned_type IS DISTINCT FROM 'uuid' THEN
    SELECT COUNT(*) INTO invalid_count
    FROM signal_moi.signalements
    WHERE assigned_to IS NOT NULL
      AND assigned_to::text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
    IF invalid_count > 0 THEN
      RAISE EXCEPTION 'Migration interrompue : % valeur(s) assigned_to ne sont pas des UUID.', invalid_count;
    END IF;
    ALTER TABLE signal_moi.signalements
      ALTER COLUMN assigned_to TYPE UUID USING NULLIF(assigned_to::text, '')::uuid;
  END IF;

  IF transferred_type IS DISTINCT FROM 'uuid' THEN
    SELECT COUNT(*) INTO invalid_count
    FROM signal_moi.signalements
    WHERE transferred_from IS NOT NULL
      AND transferred_from::text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
    IF invalid_count > 0 THEN
      RAISE EXCEPTION 'Migration interrompue : % valeur(s) transferred_from ne sont pas des UUID.', invalid_count;
    END IF;
    ALTER TABLE signal_moi.signalements
      ALTER COLUMN transferred_from TYPE UUID USING NULLIF(transferred_from::text, '')::uuid;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_signalements_assigned_to
  ON signal_moi.signalements(assigned_to);
CREATE INDEX IF NOT EXISTS idx_signalements_transferred_from
  ON signal_moi.signalements(transferred_from);
