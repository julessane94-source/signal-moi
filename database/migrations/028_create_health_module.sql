-- Signal-Moi Santé: structures, campagnes et signalements communautaires.
-- Aucun dossier patient ni diagnostic nominatif n'est stocké.
CREATE TABLE IF NOT EXISTS signal_moi.health_facilities (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), name VARCHAR(180) NOT NULL,
 facility_type VARCHAR(40) NOT NULL CHECK (facility_type IN ('poste_sante','centre_sante','hopital','case_sante','pharmacie','autre')),
 region VARCHAR(120), commune VARCHAR(120) NOT NULL, locality VARCHAR(180), address TEXT, phone VARCHAR(40),
 services TEXT[] NOT NULL DEFAULT '{}', latitude NUMERIC(10,7), longitude NUMERIC(10,7),
 is_published BOOLEAN NOT NULL DEFAULT FALSE, created_by UUID REFERENCES signal_moi.users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 CHECK ((latitude IS NULL AND longitude IS NULL) OR (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180))
);
CREATE INDEX IF NOT EXISTS idx_health_facilities_public ON signal_moi.health_facilities(is_published,commune);
CREATE INDEX IF NOT EXISTS idx_health_facilities_geo ON signal_moi.health_facilities(latitude,longitude);
CREATE TABLE IF NOT EXISTS signal_moi.health_reports (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), category VARCHAR(32) NOT NULL CHECK(category IN ('acces_soins','equipement','hygiene','eau_assainissement','rupture_service','prevention','autre')),
 title VARCHAR(180) NOT NULL, description TEXT NOT NULL, region VARCHAR(120), commune VARCHAR(120) NOT NULL, locality VARCHAR(180),
 latitude NUMERIC(10,7), longitude NUMERIC(10,7),
 status VARCHAR(24) NOT NULL DEFAULT 'nouveau' CHECK(status IN ('nouveau','en_verification','transmis','en_cours','resolu','rejete')),
 created_by UUID REFERENCES signal_moi.users(id) ON DELETE SET NULL, assigned_to UUID REFERENCES signal_moi.users(id) ON DELETE SET NULL,
 resolution_note TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 CHECK ((latitude IS NULL AND longitude IS NULL) OR (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180))
);
CREATE INDEX IF NOT EXISTS idx_health_reports_commune ON signal_moi.health_reports(LOWER(commune),status,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_health_reports_status ON signal_moi.health_reports(status,created_at DESC);
CREATE TABLE IF NOT EXISTS signal_moi.health_report_events (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), report_id UUID NOT NULL REFERENCES signal_moi.health_reports(id) ON DELETE CASCADE,
 actor_id UUID REFERENCES signal_moi.users(id) ON DELETE SET NULL, previous_status VARCHAR(24), new_status VARCHAR(24) NOT NULL,
 comment TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_health_report_events_report ON signal_moi.health_report_events(report_id,created_at);
CREATE TABLE IF NOT EXISTS signal_moi.health_campaigns (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), title VARCHAR(180) NOT NULL, description TEXT NOT NULL,
 campaign_type VARCHAR(40) NOT NULL CHECK(campaign_type IN ('vaccination','depistage','sensibilisation','hygiene','nutrition','autre')),
 region VARCHAR(120), commune VARCHAR(120) NOT NULL, locality VARCHAR(180), venue TEXT,
 starts_at TIMESTAMPTZ, ends_at TIMESTAMPTZ, contact_public VARCHAR(120),
 status VARCHAR(20) NOT NULL DEFAULT 'brouillon' CHECK(status IN ('brouillon','publiee','terminee','annulee')),
 created_by UUID REFERENCES signal_moi.users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 CHECK(ends_at IS NULL OR starts_at IS NULL OR ends_at>=starts_at)
);
CREATE INDEX IF NOT EXISTS idx_health_campaigns_public ON signal_moi.health_campaigns(status,starts_at);
