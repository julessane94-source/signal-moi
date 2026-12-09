const express = require('express');
const db = require('../config/database');
const { protect } = require('../middleware/auth.middleware');
const { canManage, cleanText, getAccessScope, hasCapability, canAccessCommune } = require('../utils/environmental.validation');

const router = express.Router();
const THEMES = new Set(['dechets', 'eau', 'climat']);
const TAXA = new Set(['faune', 'flore', 'champignon', 'autre']);
const SEVERITIES = new Set(['information', 'faible', 'moderee', 'elevee', 'critique']);
const COMMUNES = ['Sédhiou', 'Djirédji', 'Goudomp', 'Oudoucar', 'Bona', 'Diannah Malary', 'Diannah Ba'];
const numberOrNull = (value) => value === '' || value === null || value === undefined ? null : Number(value);
const validCoordinates = (lat, lon) => (lat === null && lon === null) ||
  (Number.isFinite(lat) && lat >= -90 && lat <= 90 && Number.isFinite(lon) && lon >= -180 && lon <= 180);
const managerOnly = (req, res, capability = 'alerts:read') => {
  if (!hasCapability(req.user, capability)) {
    res.status(403).json({ success: false, error: 'Cette fonctionnalité n’est pas autorisée pour votre rôle Signal-Moi Vert.' });
    return null;
  }
  const scope = getAccessScope(req.user);
  if (!scope.global && !scope.commune) {
    res.status(403).json({ success: false, error: 'Aucune commune/zone n’est affectée à ce compte. Contactez un administrateur.' });
    return null;
  }
  return scope;
};
const checkSubmittedCommune = (req, res, commune, scope) => {
  if (!commune) {
    res.status(400).json({ success: false, error: 'La commune est obligatoire.' });
    return false;
  }
  if (!scope.global && !canAccessCommune(req.user, commune)) {
    res.status(403).json({ success: false, error: 'Vous ne pouvez intervenir que dans votre commune/zone d’affectation.' });
    return false;
  }
  return true;
};

// Équipe Vert : données professionnelles minimales, limitées au périmètre du responsable.
router.get('/team', protect, async (req, res) => {
  const scope = managerOnly(req, res, 'team:read');
  if (!scope) return;
  try {
    const result = await db.query(
      `SELECT id, prenom, nom, role, quartier, is_active
       FROM signal_moi.users
       WHERE LOWER(role) IN ('environnement','environnementaliste','coordinateur_vert','relais_vert')
         AND is_active = true
         AND ($1::text IS NULL OR LOWER(quartier) = LOWER($1))
       ORDER BY LOWER(role), prenom, nom`,
      [scope.commune]
    );
    return res.json({ success: true, team: result.rows });
  } catch (error) {
    console.error('[VERT TEAM]', error.message);
    return res.status(500).json({ success: false, error: 'Consultation de l’équipe Vert indisponible.' });
  }
});

// Carte : uniquement les alertes géolocalisées, sans données personnelles.
router.get('/map/alerts', protect, async (req, res) => {
  const scope = managerOnly(req, res, 'alerts:read');
  if (!scope) return;
  try {
    const values = [];
    const conditions = ['latitude IS NOT NULL', 'longitude IS NOT NULL'];
    if (!scope.global) { values.push(scope.commune); conditions.push(`LOWER(commune) = LOWER($${values.length})`); }
    const commune = cleanText(req.query.commune, 120);
    const category = cleanText(req.query.category, 40);
    if (commune) { values.push(commune); conditions.push(`LOWER(commune) = LOWER($${values.length})`); }
    if (category) { values.push(category); conditions.push(`category = $${values.length}`); }
    const result = await db.query(
      `SELECT id, title, category, commune, locality, latitude, longitude, status, created_at
       FROM signal_moi.environmental_reports WHERE ${conditions.join(' AND ')}
       ORDER BY created_at DESC LIMIT 1000`, values
    );
    res.json({ success: true, alerts: result.rows });
  } catch (error) {
    console.error('[VERT MAP]', error.message);
    res.status(500).json({ success: false, error: 'Chargement de la carte impossible.' });
  }
});

// Relevés quantitatifs : déchets, eau et risques climatiques.
router.get('/observations', protect, async (req, res) => {
  const scope = managerOnly(req, res, 'field:submit');
  if (!scope) return;
  try {
    const values = [], where = [];
    if (!scope.global) { values.push(scope.commune); where.push(`LOWER(commune) = LOWER($${values.length})`); }
    if (String(req.user.role || '').trim().toLowerCase() === 'relais_vert') { values.push(req.user.id); where.push(`created_by = $${values.length}`); }
    const commune = cleanText(req.query.commune, 120);
    const theme = cleanText(req.query.theme, 24);
    if (commune) { values.push(commune); where.push(`LOWER(commune) = LOWER($${values.length})`); }
    if (THEMES.has(theme)) { values.push(theme); where.push(`theme = $${values.length}`); }
    values.push(Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 100, 1), 500));
    const result = await db.query(
      `SELECT id, commune, locality, theme, indicator, value, unit, severity, notes,
              latitude, longitude, observed_at, created_at
       FROM signal_moi.environmental_observations ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY observed_at DESC, created_at DESC LIMIT $${values.length}`, values
    );
    res.json({ success: true, observations: result.rows });
  } catch (error) {
    console.error('[VERT OBSERVATIONS]', error.message);
    res.status(500).json({ success: false, error: 'Consultation des relevés impossible.' });
  }
});

router.post('/observations', protect, async (req, res) => {
  const scope = managerOnly(req, res, 'field:submit');
  if (!scope) return;
  const body = req.body || {};
  const commune = cleanText(body.commune, 120);
  const theme = cleanText(body.theme, 24);
  const indicator = cleanText(body.indicator, 80);
  const value = numberOrNull(body.value);
  const latitude = numberOrNull(body.latitude), longitude = numberOrNull(body.longitude);
  const severity = cleanText(body.severity, 16) || 'information';
  const observedAt = cleanText(body.observedAt, 10) || null;
  if (!checkSubmittedCommune(req, res, commune, scope)) return;
  if (!THEMES.has(theme) || !indicator || (value !== null && !Number.isFinite(value)) ||
      !SEVERITIES.has(severity) || !validCoordinates(latitude, longitude)) {
    return res.status(400).json({ success: false, error: 'Commune, thème, indicateur et coordonnées/valeurs valides sont requis.' });
  }
  try {
    const result = await db.query(
      `INSERT INTO signal_moi.environmental_observations
       (created_by, commune, locality, theme, indicator, value, unit, severity, notes, latitude, longitude, observed_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,COALESCE($12::date,CURRENT_DATE)) RETURNING *`,
      [req.user.id, commune, cleanText(body.locality, 180) || null, theme, indicator, value,
       cleanText(body.unit, 40) || null, severity, cleanText(body.notes, 3000) || null,
       latitude, longitude, observedAt]
    );
    res.status(201).json({ success: true, observation: result.rows[0] });
  } catch (error) {
    console.error('[VERT OBSERVATION CREATE]', error.message);
    res.status(500).json({ success: false, error: 'Enregistrement du relevé impossible.' });
  }
});

// Registre faune/flore/habitats : toute observation est explicitement non vérifiée par défaut.
router.get('/biodiversity', protect, async (req, res) => {
  const scope = managerOnly(req, res, 'ecology:read');
  if (!scope) return;
  try {
    const values = [], where = [];
    if (!scope.global) { values.push(scope.commune); where.push(`LOWER(commune) = LOWER($${values.length})`); }
    const commune = cleanText(req.query.commune, 120);
    const taxon = cleanText(req.query.taxon, 24);
    if (commune) { values.push(commune); where.push(`LOWER(commune) = LOWER($${values.length})`); }
    if (TAXA.has(taxon)) { values.push(taxon); where.push(`taxon = $${values.length}`); }
    values.push(Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 100, 1), 500));
    const result = await db.query(
      `SELECT id, commune, locality, species_name, scientific_name, taxon, habitat,
              conservation_status, abundance, threats, notes, photo_url, latitude, longitude,
              observed_at, verification_status, created_at
       FROM signal_moi.biodiversity_records ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY observed_at DESC, created_at DESC LIMIT $${values.length}`, values
    );
    res.json({ success: true, records: result.rows });
  } catch (error) {
    console.error('[VERT BIODIVERSITY]', error.message);
    res.status(500).json({ success: false, error: 'Consultation du registre de biodiversité impossible.' });
  }
});

router.post('/biodiversity', protect, async (req, res) => {
  const scope = managerOnly(req, res, 'ecology:write');
  if (!scope) return;
  const body = req.body || {};
  const commune = cleanText(body.commune, 120);
  const species = cleanText(body.speciesName, 180);
  const taxon = cleanText(body.taxon, 24);
  const habitat = cleanText(body.habitat, 180);
  const latitude = numberOrNull(body.latitude), longitude = numberOrNull(body.longitude);
  const observedAt = cleanText(body.observedAt, 10) || null;
  if (!checkSubmittedCommune(req, res, commune, scope)) return;
  if (!species || !TAXA.has(taxon) || !habitat || !validCoordinates(latitude, longitude)) {
    return res.status(400).json({ success: false, error: 'Commune, espèce, groupe taxonomique et habitat sont obligatoires.' });
  }
  try {
    const result = await db.query(
      `INSERT INTO signal_moi.biodiversity_records
       (created_by, commune, locality, species_name, scientific_name, taxon, habitat,
        conservation_status, abundance, threats, notes, photo_url, latitude, longitude, observed_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,COALESCE($15::date,CURRENT_DATE))
       RETURNING *`,
      [req.user.id, commune, cleanText(body.locality, 180) || null, species,
       cleanText(body.scientificName, 180) || null, taxon, habitat,
       cleanText(body.conservationStatus, 80) || null, cleanText(body.abundance, 80) || null,
       cleanText(body.threats, 2000) || null, cleanText(body.notes, 3000) || null,
       cleanText(body.photoUrl, 1000) || null, latitude, longitude, observedAt]
    );
    res.status(201).json({ success: true, record: result.rows[0] });
  } catch (error) {
    console.error('[VERT BIODIVERSITY CREATE]', error.message);
    res.status(500).json({ success: false, error: 'Enregistrement de l’observation impossible.' });
  }
});

router.patch('/biodiversity/:id/verification', protect, async (req, res) => {
  const scope = managerOnly(req, res, 'ecology:verify');
  if (!scope) return;
  const status = cleanText(req.body?.verificationStatus, 20);
  if (!['a_verifier', 'verifie', 'rejete'].includes(status)) {
    return res.status(400).json({ success: false, error: 'Statut de vérification invalide.' });
  }
  try {
    const result = await db.query(
      `UPDATE signal_moi.biodiversity_records SET verification_status = $2 WHERE id = $1 AND ($3::text IS NULL OR LOWER(commune) = LOWER($3)) RETURNING id, verification_status`,
      [req.params.id, status, scope.commune]
    );
    if (!result.rows[0]) return res.status(404).json({ success: false, error: 'Observation introuvable.' });
    res.json({ success: true, record: result.rows[0] });
  } catch (error) {
    console.error('[VERT BIODIVERSITY VERIFY]', error.message);
    res.status(500).json({ success: false, error: 'Vérification impossible.' });
  }
});

// Données consolidées pour les rapports périodiques ; pas de coordonnées ni de données personnelles.
router.get('/reports/periodic', protect, async (req, res) => {
  const scope = managerOnly(req, res, 'reports:read');
  if (!scope) return;
  const from = cleanText(req.query.from, 10) || null;
  const to = cleanText(req.query.to, 10) || null;
  try {
    const [alerts, observations, biodiversity, communeStats] = await Promise.all([
      db.query(`SELECT COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE status NOT IN ('resolu','rejete'))::int AS active,
        COUNT(*) FILTER (WHERE status = 'resolu')::int AS resolved
        FROM signal_moi.environmental_reports
        WHERE ($1::date IS NULL OR created_at::date >= $1::date)
          AND ($2::date IS NULL OR created_at::date <= $2::date)
          AND ($3::text IS NULL OR LOWER(commune) = LOWER($3))`, [from, to, scope.commune]),
      db.query(`SELECT theme, indicator, unit, COUNT(*)::int AS records,
        AVG(value)::numeric(14,2) AS average_value, MAX(value) AS maximum_value
        FROM signal_moi.environmental_observations
        WHERE ($1::date IS NULL OR observed_at >= $1::date)
          AND ($2::date IS NULL OR observed_at <= $2::date)
          AND ($3::text IS NULL OR LOWER(commune) = LOWER($3))
        GROUP BY theme, indicator, unit ORDER BY theme, indicator`, [from, to, scope.commune]),
      db.query(`SELECT COUNT(*)::int AS records,
        COUNT(DISTINCT species_name)::int AS species,
        COUNT(*) FILTER (WHERE verification_status = 'verifie')::int AS verified,
        COUNT(*) FILTER (WHERE verification_status = 'a_verifier')::int AS pending
        FROM signal_moi.biodiversity_records
        WHERE ($1::date IS NULL OR observed_at >= $1::date)
          AND ($2::date IS NULL OR observed_at <= $2::date)
          AND ($3::text IS NULL OR LOWER(commune) = LOWER($3))`, [from, to, scope.commune]),
      db.query(`SELECT pilot.commune,
        (SELECT COUNT(*)::int FROM signal_moi.environmental_reports r
          WHERE LOWER(r.commune) = LOWER(pilot.commune)
            AND ($1::date IS NULL OR r.created_at::date >= $1::date)
            AND ($2::date IS NULL OR r.created_at::date <= $2::date)) AS alerts,
        (SELECT COUNT(*)::int FROM signal_moi.environmental_reports r
          WHERE LOWER(r.commune) = LOWER(pilot.commune)
            AND r.status NOT IN ('resolu','rejete')
            AND ($1::date IS NULL OR r.created_at::date >= $1::date)
            AND ($2::date IS NULL OR r.created_at::date <= $2::date)) AS active,
        (SELECT COUNT(*)::int FROM signal_moi.environmental_observations o
          WHERE LOWER(o.commune) = LOWER(pilot.commune)
            AND ($1::date IS NULL OR o.observed_at >= $1::date)
            AND ($2::date IS NULL OR o.observed_at <= $2::date)) AS observations,
        (SELECT COUNT(*)::int FROM signal_moi.biodiversity_records b
          WHERE LOWER(b.commune) = LOWER(pilot.commune)
            AND ($1::date IS NULL OR b.observed_at >= $1::date)
            AND ($2::date IS NULL OR b.observed_at <= $2::date)) AS species,
        (SELECT COUNT(*)::int FROM signal_moi.environmental_habitats h
          WHERE LOWER(h.commune) = LOWER(pilot.commune)
            AND ($1::date IS NULL OR h.observed_at >= $1::date)
            AND ($2::date IS NULL OR h.observed_at <= $2::date)) AS habitats
        FROM (VALUES ('Sédhiou'),('Djirédji'),('Goudomp'),('Oudoucar'),('Bona'),('Diannah Malary'),('Diannah Ba')) AS pilot(commune)
        WHERE ($3::text IS NULL OR LOWER(pilot.commune) = LOWER($3))
        ORDER BY alerts DESC, pilot.commune`, [from, to, scope.commune])
    ]);
    res.json({ success: true, period: { from, to }, communesPilotes: scope.global ? COMMUNES : [scope.commune],
      alerts: alerts.rows[0], observations: observations.rows,
      biodiversity: biodiversity.rows[0], communes: communeStats.rows });
  } catch (error) {
    console.error('[VERT PERIODIC REPORT]', error.message);
    res.status(500).json({ success: false, error: 'Génération du rapport périodique impossible.' });
  }
});

router.get('/habitats', protect, async (req, res) => {
  const scope = managerOnly(req, res, 'ecology:read');
  if (!scope) return;
  try {
    const values = [], where = [];
    if (!scope.global) { values.push(scope.commune); where.push(`LOWER(commune) = LOWER($${values.length})`); }
    const commune = cleanText(req.query.commune, 120);
    if (commune) { values.push(commune); where.push(`LOWER(commune) = LOWER($${values.length})`); }
    values.push(Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 100, 1), 500));
    const result = await db.query(
      `SELECT id, commune, locality, habitat_name, habitat_type, ecological_state,
        area_estimate, area_unit, threats, notes, latitude, longitude, observed_at,
        verification_status, created_at
       FROM signal_moi.environmental_habitats ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY observed_at DESC, created_at DESC LIMIT $${values.length}`, values
    );
    res.json({ success: true, habitats: result.rows });
  } catch (error) {
    console.error('[VERT HABITATS]', error.message);
    res.status(500).json({ success: false, error: 'Consultation du registre des habitats impossible.' });
  }
});

router.post('/habitats', protect, async (req, res) => {
  const scope = managerOnly(req, res, 'ecology:write');
  if (!scope) return;
  const body = req.body || {};
  const commune = cleanText(body.commune, 120);
  const name = cleanText(body.habitatName, 180);
  const type = cleanText(body.habitatType, 80);
  const state = cleanText(body.ecologicalState, 24) || 'non_evalue';
  const latitude = numberOrNull(body.latitude), longitude = numberOrNull(body.longitude);
  const area = numberOrNull(body.areaEstimate);
  const observedAt = cleanText(body.observedAt, 10) || null;
  if (!checkSubmittedCommune(req, res, commune, scope)) return;
  if (!name || !type || !['bon','degrade','tres_degrade','non_evalue'].includes(state) ||
      (area !== null && (!Number.isFinite(area) || area < 0)) || !validCoordinates(latitude, longitude)) {
    return res.status(400).json({ success: false, error: 'Commune, nom, type d’habitat et valeurs valides sont requis.' });
  }
  try {
    const result = await db.query(
      `INSERT INTO signal_moi.environmental_habitats
       (created_by, commune, locality, habitat_name, habitat_type, ecological_state,
        area_estimate, area_unit, threats, notes, latitude, longitude, observed_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,COALESCE($13::date,CURRENT_DATE))
       RETURNING *`,
      [req.user.id, commune, cleanText(body.locality, 180) || null, name, type, state,
       area, cleanText(body.areaUnit, 24) || null, cleanText(body.threats, 2000) || null,
       cleanText(body.notes, 3000) || null, latitude, longitude, observedAt]
    );
    res.status(201).json({ success: true, habitat: result.rows[0] });
  } catch (error) {
    console.error('[VERT HABITAT CREATE]', error.message);
    res.status(500).json({ success: false, error: 'Enregistrement de l’habitat impossible.' });
  }
});


router.patch('/habitats/:id/verification', protect, async (req, res) => {
  const scope = managerOnly(req, res, 'ecology:verify');
  if (!scope) return;
  const status = cleanText(req.body?.verificationStatus, 20);
  if (!['a_verifier', 'verifie', 'rejete'].includes(status)) {
    return res.status(400).json({ success: false, error: 'Statut de vérification invalide.' });
  }
  try {
    const result = await db.query(
      `UPDATE signal_moi.environmental_habitats SET verification_status = $2 WHERE id = $1 AND ($3::text IS NULL OR LOWER(commune) = LOWER($3)) RETURNING id, verification_status`,
      [req.params.id, status, scope.commune]
    );
    if (!result.rows[0]) return res.status(404).json({ success: false, error: 'Habitat introuvable.' });
    res.json({ success: true, habitat: result.rows[0] });
  } catch (error) {
    console.error('[VERT HABITAT VERIFY]', error.message);
    res.status(500).json({ success: false, error: 'Vérification de l’habitat impossible.' });
  }
});


/**
 * Vue nationale de pilotage : agrégats sans données personnelles.
 * Réservée aux rôles disposant d'un périmètre global (administration / responsable environnement).
 */
router.get('/observatory/national', protect, async (req, res) => {
  const scope = managerOnly(req, res, 'reports:read');
  if (!scope) return;
  if (!scope.global) {
    return res.status(403).json({ success: false, error: 'La vue nationale est réservée à la supervision générale.' });
  }

  try {
    const [reports, observations, tasks, biodiversity, habitats, climate, communes] = await Promise.all([
      db.query(`SELECT COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE status NOT IN ('resolu','rejete'))::int AS active,
        COUNT(*) FILTER (WHERE status = 'resolu')::int AS resolved,
        COUNT(*) FILTER (WHERE latitude IS NOT NULL AND longitude IS NOT NULL)::int AS geolocated
        FROM signal_moi.environmental_reports`),
      db.query(`SELECT COUNT(*)::int AS total,
        COUNT(DISTINCT commune)::int AS communes,
        COUNT(DISTINCT theme)::int AS themes,
        COUNT(*) FILTER (WHERE severity IN ('elevee','critique'))::int AS high_severity,
        MAX(observed_at) AS last_observation
        FROM signal_moi.environmental_observations`),
      db.query(`SELECT COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE status = 'validee')::int AS validated,
        COUNT(*) FILTER (WHERE status = 'soumise')::int AS submitted,
        COUNT(*) FILTER (WHERE status IN ('a_faire','en_cours','a_reprendre'))::int AS in_progress,
        COUNT(*) FILTER (WHERE result_summary IS NOT NULL AND BTRIM(result_summary) <> '')::int AS with_results,
        MAX(updated_at) AS last_update
        FROM signal_moi.environmental_tasks`),
      db.query(`SELECT COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE verification_status = 'verifie')::int AS verified,
        COUNT(*) FILTER (WHERE verification_status = 'a_verifier')::int AS pending,
        COUNT(DISTINCT commune)::int AS communes
        FROM signal_moi.biodiversity_records`),
      db.query(`SELECT COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE verification_status = 'verifie')::int AS verified,
        COUNT(*) FILTER (WHERE ecological_state IN ('degrade','tres_degrade'))::int AS degraded
        FROM signal_moi.environmental_habitats`),
      db.query(`SELECT
        (SELECT COUNT(*)::int FROM signal_moi.environmental_climate_alerts WHERE forecast_date >= CURRENT_DATE) AS active_alerts,
        (SELECT COUNT(*)::int FROM signal_moi.environmental_climate_subscriptions WHERE enabled = true) AS active_subscriptions,
        (SELECT COUNT(DISTINCT commune)::int FROM signal_moi.environmental_climate_subscriptions WHERE enabled = true) AS covered_communes`),
      db.query(`WITH all_data AS (
        SELECT commune, 'report'::text AS kind FROM signal_moi.environmental_reports
        UNION ALL SELECT commune, 'observation' FROM signal_moi.environmental_observations
        UNION ALL SELECT commune, 'task' FROM signal_moi.environmental_tasks
        UNION ALL SELECT commune, 'biodiversity' FROM signal_moi.biodiversity_records
        UNION ALL SELECT commune, 'habitat' FROM signal_moi.environmental_habitats
        UNION ALL SELECT commune, 'climate_alert' FROM signal_moi.environmental_climate_alerts WHERE forecast_date >= CURRENT_DATE
      )
      SELECT commune,
        COUNT(*) FILTER (WHERE kind = 'report')::int AS reports,
        COUNT(*) FILTER (WHERE kind = 'observation')::int AS observations,
        COUNT(*) FILTER (WHERE kind = 'task')::int AS tasks,
        COUNT(*) FILTER (WHERE kind = 'biodiversity')::int AS biodiversity,
        COUNT(*) FILTER (WHERE kind = 'habitat')::int AS habitats,
        COUNT(*) FILTER (WHERE kind = 'climate_alert')::int AS climate_alerts
      FROM all_data
      GROUP BY commune
      ORDER BY reports DESC, observations DESC, commune ASC
      LIMIT 100`)
    ]);

    return res.json({
      success: true,
      scope: 'national',
      generatedAt: new Date().toISOString(),
      totals: {
        reports: reports.rows[0],
        observations: observations.rows[0],
        tasks: tasks.rows[0],
        biodiversity: biodiversity.rows[0],
        habitats: habitats.rows[0],
        climate: climate.rows[0]
      },
      communes: communes.rows
    });
  } catch (error) {
    console.error('[VERT NATIONAL OBSERVATORY]', error.message);
    return res.status(500).json({ success: false, error: 'Consolidation nationale des données indisponible.' });
  }
});

module.exports = router;
