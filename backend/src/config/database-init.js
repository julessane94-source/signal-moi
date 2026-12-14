/**
 * Bootstrap PostgreSQL idempotent au démarrage.
 * Les CREATE TABLE/INDEX IF NOT EXISTS préservent les tables déjà présentes.
 */
const fs = require('fs');
const path = require('path');
const sequelize = require('./database');

const initializeDatabase = async () => {
  // Le dépôt local garde database/ à la racine, tandis que le Dockerfile
  // copie ce dossier dans /app/database après avoir aplati backend/ dans /app.
  const databaseCandidates = [
    path.resolve(__dirname, '../../../database'),
    path.resolve(__dirname, '../../database')
  ];
  const databaseRoot = databaseCandidates.find((candidate) =>
    fs.existsSync(path.join(candidate, 'init_postgres.sql'))
  );
  if (!databaseRoot) {
    throw new Error('Dossier database/ introuvable (racine du dépôt ou image Docker).');
  }
  // Migrations PostgreSQL vérifiées et ré-exécutables sans effet destructif.
  // Les migrations 017 (reconstruction de user_id) et 019 (désaffectation
  // de dossiers existants) restent volontairement hors du démarrage automatique.
  const schemaFiles = [
    'init_postgres.sql',
    'migrations/002_add_image_to_signalements.sql',
    'migrations/003_add_citoyenne_type.sql',
    'migrations/004_add_followed_cases.sql',
    'migrations/005_add_campagnes_inscriptions.sql',
    'migrations/006_add_contact_messages.sql',
    'migrations/008_add_image_column.sql',
    'migrations/009_add_image_column_campagnes.sql',
    'migrations/010_add_assigned_to_column.sql',
    'migrations/011_add_collaborators_and_anonymous_signatures.sql',
    'migrations/012_add_logo_data_to_site_config.sql',
    'migrations/013_create_missing_site_config_table.sql',
    'migrations/014_add_collaborator_signalement_types.sql',
    'migrations/015_add_police_dispatch_settings.sql',
    'migrations/016_sync_signalement_types.sql',
    'migrations/018_add_emergency_live_types_for_police.sql',
    'migrations/020_create_posts_table.sql',
    'migrations/021_create_environmental_register.sql',
    'migrations/022_create_environmental_observatory.sql',
    'migrations/023_create_environmental_habitats.sql',
    'migrations/024_add_post_category.sql',
    'migrations/025_add_signalement_confirmations.sql',
    'migrations/026_create_environmental_operations_and_climate.sql',
    'migrations/027_add_environmental_task_evidence.sql',
    'migrations/028_create_health_module.sql',
    'migrations/029_add_user_terms_acceptance.sql',
    'migrations/030_add_gps_and_report_validation.sql',
    'migrations/031_create_womens_participation.sql',
    'migrations/032_women_instances_representatives_violence.sql',
    'migrations/033_create_women_election_watch.sql',
    'migrations/034_women_election_report_audit.sql',
    'migrations/035_map_item_removals.sql'
  ].map((relativePath) => path.join(databaseRoot, relativePath));

  for (const file of schemaFiles) {
    if (!fs.existsSync(file)) {
      throw new Error(`Fichier de schéma PostgreSQL introuvable: ${path.basename(file)}`);
    }
    const sql = fs.readFileSync(file, 'utf8');
    await sequelize.query(sql);
    console.log(`✅ Schéma PostgreSQL appliqué: ${path.basename(file)}`);
  }

  await sequelize.query(
    `ALTER TABLE signal_moi.fichiers
       ADD COLUMN IF NOT EXISTS file_data BYTEA`
  );
  await sequelize.query(
    `ALTER TABLE signal_moi.fichiers
       ADD COLUMN IF NOT EXISTS campagne_id UUID`
  );
  await sequelize.query(
    `ALTER TABLE signal_moi.fichiers
       ALTER COLUMN signalement_id DROP NOT NULL`
  );
  await sequelize.query(
    `CREATE INDEX IF NOT EXISTS idx_fichiers_campagne
       ON signal_moi.fichiers(campagne_id)`
  );
  await provisionInitialAdmin();
};


/**
 * Création initiale facultative d'un compte administrateur.
 * Activer uniquement avec INITIAL_ADMIN_EMAIL et INITIAL_ADMIN_PASSWORD dans Render,
 * puis retirer ces deux variables après le premier déploiement réussi.
 */
const provisionInitialAdmin = async () => {
  const email = String(process.env.INITIAL_ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.INITIAL_ADMIN_PASSWORD || '';
  if (!email && !password) return;
  if (!email || !password) {
    throw new Error('INITIAL_ADMIN_EMAIL et INITIAL_ADMIN_PASSWORD doivent être définis ensemble.');
  }
  if (password.length < 12 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) {
    throw new Error('Le mot de passe initial admin ne respecte pas la politique de sécurité.');
  }

  const bcrypt = require('bcrypt');
  const hashedPassword = await bcrypt.hash(password, 12);
  await sequelize.query(
    `INSERT INTO signal_moi.users
      (prenom, nom, email, telephone, password, role, is_active, email_verified)
     VALUES ('Administrateur', 'Signal-moi', $1, '', $2, 'admin', true, true)
     ON CONFLICT (email) DO UPDATE SET
       password = EXCLUDED.password,
       role = 'admin',
       is_active = true,
       email_verified = true,
       updated_at = NOW()`,
    [email, hashedPassword]
  );
  console.log('✅ Compte administrateur initial créé ou actualisé.');
};

module.exports = { initializeDatabase };
