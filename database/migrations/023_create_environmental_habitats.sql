-- Registre autonome des habitats naturels et zones écologiques.
CREATE TABLE IF NOT EXISTS signal_moi.environmental_habitats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by UUID NOT NULL REFERENCES signal_moi.users(id) ON DELETE RESTRICT,
  commune VARCHAR(120) NOT NULL,
  locality VARCHAR(180),
  habitat_name VARCHAR(180) NOT NULL,
  habitat_type VARCHAR(80) NOT NULL,
  ecological_state VARCHAR(24) NOT NULL DEFAULT 'non_evalue'
    CHECK (ecological_state IN ('bon','degrade','tres_degrade','non_evalue')),
  area_estimate NUMERIC(14,3),
  area_unit VARCHAR(24),
  threats TEXT,
  notes TEXT,
  latitude NUMERIC(10,8),
  longitude NUMERIC(11,8),
  observed_at DATE NOT NULL DEFAULT CURRENT_DATE,
  verification_status VARCHAR(20) NOT NULL DEFAULT 'a_verifier'
    CHECK (verification_status IN ('a_verifier','verifie','rejete')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT environmental_habitat_coordinates CHECK (
    (latitude IS NULL AND longitude IS NULL) OR
    (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180)
  )
);
CREATE INDEX IF NOT EXISTS idx_environmental_habitats_commune_date
  ON signal_moi.environmental_habitats(commune, observed_at DESC);
