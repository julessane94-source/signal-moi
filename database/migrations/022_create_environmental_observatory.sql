-- Modules de suivi territorial Signal-Moi Vert : biodiversité, ressources et risques.
CREATE TABLE IF NOT EXISTS signal_moi.environmental_observations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by UUID NOT NULL REFERENCES signal_moi.users(id) ON DELETE RESTRICT,
  commune VARCHAR(120) NOT NULL,
  locality VARCHAR(180),
  theme VARCHAR(24) NOT NULL CHECK (theme IN ('dechets','eau','climat')),
  indicator VARCHAR(80) NOT NULL,
  value NUMERIC(14,3),
  unit VARCHAR(40),
  severity VARCHAR(16) NOT NULL DEFAULT 'information'
    CHECK (severity IN ('information','faible','moderee','elevee','critique')),
  notes TEXT,
  latitude NUMERIC(10,8),
  longitude NUMERIC(11,8),
  observed_at DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT environmental_observation_coordinates CHECK (
    (latitude IS NULL AND longitude IS NULL) OR
    (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180)
  )
);
CREATE INDEX IF NOT EXISTS idx_environmental_observations_commune_date
  ON signal_moi.environmental_observations(commune, observed_at DESC);
CREATE INDEX IF NOT EXISTS idx_environmental_observations_theme_date
  ON signal_moi.environmental_observations(theme, observed_at DESC);

CREATE TABLE IF NOT EXISTS signal_moi.biodiversity_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by UUID NOT NULL REFERENCES signal_moi.users(id) ON DELETE RESTRICT,
  commune VARCHAR(120) NOT NULL,
  locality VARCHAR(180),
  species_name VARCHAR(180) NOT NULL,
  scientific_name VARCHAR(180),
  taxon VARCHAR(24) NOT NULL CHECK (taxon IN ('faune','flore','champignon','autre')),
  habitat VARCHAR(180) NOT NULL,
  conservation_status VARCHAR(80),
  abundance VARCHAR(80),
  threats TEXT,
  notes TEXT,
  photo_url TEXT,
  latitude NUMERIC(10,8),
  longitude NUMERIC(11,8),
  observed_at DATE NOT NULL DEFAULT CURRENT_DATE,
  verification_status VARCHAR(20) NOT NULL DEFAULT 'a_verifier'
    CHECK (verification_status IN ('a_verifier','verifie','rejete')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT biodiversity_coordinates CHECK (
    (latitude IS NULL AND longitude IS NULL) OR
    (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180)
  )
);
CREATE INDEX IF NOT EXISTS idx_biodiversity_commune_date
  ON signal_moi.biodiversity_records(commune, observed_at DESC);
CREATE INDEX IF NOT EXISTS idx_biodiversity_taxon
  ON signal_moi.biodiversity_records(taxon, species_name);

CREATE INDEX IF NOT EXISTS idx_environmental_reports_gps
  ON signal_moi.environmental_reports(latitude, longitude)
  WHERE latitude IS NOT NULL AND longitude IS NOT NULL;
