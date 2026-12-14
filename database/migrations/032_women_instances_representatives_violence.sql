CREATE TABLE IF NOT EXISTS signal_moi.women_instances (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 name VARCHAR(220) NOT NULL,
 instance_type VARCHAR(60) NOT NULL CHECK(instance_type IN ('institution','collectivite','association','service_social','sante','justice','protection','autre')),
 commune VARCHAR(120) NOT NULL,
 address TEXT,
 phone VARCHAR(40),
 email VARCHAR(180),
 website TEXT,
 description TEXT,
 is_public BOOLEAN NOT NULL DEFAULT TRUE,
 is_active BOOLEAN NOT NULL DEFAULT TRUE,
 created_by UUID REFERENCES signal_moi.users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS signal_moi.women_representatives (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 full_name VARCHAR(180) NOT NULL,
 role_title VARCHAR(180) NOT NULL,
 organization VARCHAR(220) NOT NULL,
 commune VARCHAR(120) NOT NULL,
 phone VARCHAR(40),
 email VARCHAR(180),
 mandate_start DATE,
 mandate_end DATE,
 status VARCHAR(30) NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended','ended')),
 bio TEXT,
 is_public BOOLEAN NOT NULL DEFAULT FALSE,
 created_by UUID REFERENCES signal_moi.users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS signal_moi.women_violence_reports (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 reference_code VARCHAR(24) NOT NULL UNIQUE,
 reporter_user_id UUID REFERENCES signal_moi.users(id) ON DELETE SET NULL,
 category VARCHAR(60) NOT NULL CHECK(category IN ('violence_physique','violence_sexuelle','violence_psychologique','violence_economique','harcelement','mariage_force','mutilation','cyberviolence','autre')),
 commune VARCHAR(120),
 incident_date DATE,
 immediate_danger BOOLEAN NOT NULL DEFAULT FALSE,
 narrative_ciphertext TEXT NOT NULL,
 contact_ciphertext TEXT,
 status VARCHAR(30) NOT NULL DEFAULT 'recu' CHECK(status IN ('recu','en_evaluation','oriente','en_suivi','cloture')),
 assigned_to UUID REFERENCES signal_moi.users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_women_instances_public ON signal_moi.women_instances(is_public,is_active,commune);
CREATE INDEX IF NOT EXISTS idx_women_representatives_public ON signal_moi.women_representatives(is_public,status,commune);
CREATE INDEX IF NOT EXISTS idx_women_violence_reports_status ON signal_moi.women_violence_reports(status,created_at DESC);
