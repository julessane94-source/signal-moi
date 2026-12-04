const express = require('express');
const router = express.Router();
const db = require('../config/database');
const { protect } = require('../middleware/auth.middleware');

const { validateReport, canManage, cleanText, CATEGORIES, STATUSES, getAccessScope, hasCapability, canAccessCommune } = require('../utils/environmental.validation');

const requireScopedAccess = (req, res, capability) => {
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

router.post('/reports', protect, async (req, res) => {
  const validation = validateReport(req.body);
  if (validation.error) return res.status(400).json({ success: false, error: validation.error });
  const report = validation.value;
  if (canManage(req.user) && !canAccessCommune(req.user, report.commune)) {
    return res.status(403).json({ success: false, error: 'Vous ne pouvez enregistrer une alerte que dans votre commune/zone d’affectation.' });
  }
  try {
    const result = await db.query(
      `WITH inserted AS (
         INSERT INTO signal_moi.environmental_reports
           (created_by, client_request_id, title, description, category, commune, locality, latitude, longitude)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         ON CONFLICT (created_by, client_request_id) DO NOTHING
         RETURNING *
       ), chosen AS (
         SELECT * FROM inserted
         UNION ALL
         SELECT existing.* FROM signal_moi.environmental_reports existing
         WHERE existing.created_by = $1 AND existing.client_request_id = $2
           AND $2 IS NOT NULL AND NOT EXISTS (SELECT 1 FROM inserted)
       ), logged AS (
         INSERT INTO signal_moi.environmental_report_events
           (report_id, actor_id, previous_status, new_status, comment)
         SELECT id, $1, NULL, 'nouveau', 'Alerte environnementale créée' FROM inserted
         RETURNING id
       )
       SELECT chosen.*, EXISTS (SELECT 1 FROM inserted) AS created
       FROM chosen LIMIT 1`,
      [req.user.id, report.clientRequestId, report.title, report.description, report.category,
       report.commune, report.locality, report.latitude, report.longitude]
    );
    const saved = result.rows[0];
    if (!saved) return res.status(500).json({ success: false, error: 'Enregistrement environnemental impossible.' });

    // Notifier les administrateurs et les comptes Signal-Moi Vert habilités.
    // Les rôles de terrain ne reçoivent que les alertes de leur commune affectée.
    if (saved.created) {
      try {
        await db.query(
          `INSERT INTO signal_moi.notifications
             (id, user_id, type, titre, message, reference_id, est_lu, created_at)
           SELECT gen_random_uuid(), users.id, 'environnement', 'Nouvelle alerte Signal-Moi Vert',
                  $1, $2, false, NOW()
           FROM signal_moi.users users
           WHERE users.is_active IS DISTINCT FROM false
             AND LOWER(COALESCE(users.role, '')) IN
                 ('admin','administrateur','environnement','environnementaliste','coordinateur_vert','relais_vert')
             AND (
               LOWER(COALESCE(users.role, '')) IN ('admin','administrateur','environnement')
               OR LOWER(COALESCE(users.quartier, '')) = LOWER($3)
             )`,
          [`Nouvelle alerte « ${saved.title} » enregistrée à ${saved.commune}.`, saved.id, saved.commune]
        );
      } catch (notificationError) {
        // Une panne de notification ne doit jamais annuler un signalement déjà enregistré.
        console.error('[ENVIRONMENTAL NOTIFICATION] ', notificationError.message);
      }
    }
    return res.status(saved.created ? 201 : 200).json({ success: true, created: saved.created, report: saved });
  } catch (error) {
    console.error('[ENVIRONMENTAL CREATE] ', error.message);
    return res.status(500).json({ success: false, error: 'Enregistrement environnemental indisponible.' });
  }
});

// Synthèse agrégée réservée aux responsables : aucune donnée personnelle n'est exposée.
router.get('/reports/summary', protect, async (req, res) => {
  const scope = requireScopedAccess(req, res, 'alerts:read');
  if (!scope) return;
  try {
    const [totals, statuses, categories, communes, monthly] = await Promise.all([
      db.query(`SELECT COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE status NOT IN ('resolu','rejete'))::int AS active,
        COUNT(*) FILTER (WHERE status = 'resolu')::int AS resolved,
        COUNT(*) FILTER (WHERE latitude IS NOT NULL AND longitude IS NOT NULL)::int AS geolocated
        FROM signal_moi.environmental_reports WHERE ($1::text IS NULL OR LOWER(commune) = LOWER($1))`, [scope.commune]),
      db.query(`SELECT status, COUNT(*)::int AS count FROM signal_moi.environmental_reports WHERE ($1::text IS NULL OR LOWER(commune) = LOWER($1)) GROUP BY status ORDER BY count DESC`, [scope.commune]),
      db.query(`SELECT category, COUNT(*)::int AS count FROM signal_moi.environmental_reports WHERE ($1::text IS NULL OR LOWER(commune) = LOWER($1)) GROUP BY category ORDER BY count DESC`, [scope.commune]),
      db.query(`SELECT commune, COUNT(*)::int AS count,
        COUNT(*) FILTER (WHERE status NOT IN ('resolu','rejete'))::int AS active
        FROM signal_moi.environmental_reports WHERE ($1::text IS NULL OR LOWER(commune) = LOWER($1)) GROUP BY commune ORDER BY count DESC, commune ASC LIMIT 12`, [scope.commune]),
      db.query(`SELECT TO_CHAR(DATE_TRUNC('month', created_at), 'YYYY-MM') AS month,
        COUNT(*)::int AS count FROM signal_moi.environmental_reports
        WHERE created_at >= NOW() - INTERVAL '6 months' AND ($1::text IS NULL OR LOWER(commune) = LOWER($1))
        GROUP BY DATE_TRUNC('month', created_at) ORDER BY DATE_TRUNC('month', created_at)`, [scope.commune])
    ]);
    return res.json({ success: true, totals: totals.rows[0], statuses: statuses.rows,
      categories: categories.rows, communes: communes.rows, monthly: monthly.rows });
  } catch (error) {
    console.error('[ENVIRONMENTAL SUMMARY] ', error.message);
    return res.status(500).json({ success: false, error: 'Synthèse environnementale indisponible.' });
  }
});

router.get('/reports', protect, async (req, res) => {
  const manager = canManage(req.user);
  const scope = manager ? requireScopedAccess(req, res, 'alerts:read') : null;
  if (manager && !scope) return;
  try {
    const values = [];
    const conditions = [];
    if (!manager) {
      values.push(req.user.id);
      conditions.push(`created_by = $${values.length}`);
    }
    if (manager && !scope.global) { values.push(scope.commune); conditions.push(`LOWER(commune) = LOWER($${values.length})`); }
    const status = cleanText(req.query.status, 32);
    const category = cleanText(req.query.category, 40).toLowerCase();
    const commune = cleanText(req.query.commune, 120);
    if (status && STATUSES.has(status)) {
      values.push(status); conditions.push(`status = $${values.length}`);
    }
    if (category && CATEGORIES.has(category)) {
      values.push(category); conditions.push(`category = $${values.length}`);
    }
    if (commune) {
      values.push(commune); conditions.push(`LOWER(commune) = LOWER($${values.length})`);
    }
    values.push(Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 50, 1), 100));
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await db.query(
      `SELECT id, created_by, title, description, category, commune, locality,
              latitude, longitude, status, created_at, updated_at
       FROM signal_moi.environmental_reports ${where}
       ORDER BY created_at DESC LIMIT $${values.length}`,
      values
    );
    return res.json({ success: true, reports: result.rows });
  } catch (error) {
    console.error('[ENVIRONMENTAL LIST] ', error.message);
    return res.status(500).json({ success: false, error: 'Consultation des alertes indisponible.' });
  }
});

router.patch('/reports/:id/status', protect, async (req, res) => {
  const scope = requireScopedAccess(req, res, 'alerts:manage');
  if (!scope) return;
  const status = cleanText(req.body.status, 32);
  const comment = cleanText(req.body.comment, 1000) || null;
  if (!STATUSES.has(status)) return res.status(400).json({ success: false, error: 'Statut environnemental invalide.' });
  try {
    const result = await db.query(
      `WITH previous AS (
         SELECT id, status FROM signal_moi.environmental_reports
         WHERE id = $1 AND ($5::text IS NULL OR LOWER(commune) = LOWER($5)) FOR UPDATE
       ), changed AS (
         UPDATE signal_moi.environmental_reports report
         SET status = $2, updated_at = NOW()
         FROM previous
         WHERE report.id = previous.id
         RETURNING report.*, previous.status AS previous_status
       ), logged AS (
         INSERT INTO signal_moi.environmental_report_events
           (report_id, actor_id, previous_status, new_status, comment)
         SELECT id, $3, previous_status, status, $4 FROM changed
         RETURNING id
       )
       SELECT changed.* FROM changed`,
      [req.params.id, status, req.user.id, comment, scope.commune]
    );
    if (!result.rows[0]) return res.status(404).json({ success: false, error: 'Alerte environnementale introuvable.' });
    return res.json({ success: true, report: result.rows[0] });
  } catch (error) {
    console.error('[ENVIRONMENTAL STATUS] ', error.message);
    return res.status(500).json({ success: false, error: 'Mise à jour du statut impossible.' });
  }
});

router.get('/reports/:id/events', protect, async (req, res) => {
  try {
    const manager = canManage(req.user);
    const scope = manager ? requireScopedAccess(req, res, 'alerts:read') : null;
    if (manager && !scope) return;
    const report = await db.query(
      'SELECT created_by, commune FROM signal_moi.environmental_reports WHERE id = $1',
      [req.params.id]
    );
    if (!report.rows[0] || (manager && !canAccessCommune(req.user, report.rows[0].commune))) return res.status(404).json({ success: false, error: 'Alerte environnementale introuvable.' });
    if (!manager && String(report.rows[0].created_by) !== String(req.user.id)) {
      return res.status(403).json({ success: false, error: 'Accès non autorisé.' });
    }
    const events = await db.query(
      `SELECT id, previous_status, new_status, comment, created_at
       FROM signal_moi.environmental_report_events
       WHERE report_id = $1 ORDER BY created_at ASC`,
      [req.params.id]
    );
    return res.json({ success: true, events: events.rows });
  } catch (error) {
    console.error('[ENVIRONMENTAL EVENTS] ', error.message);
    return res.status(500).json({ success: false, error: 'Historique indisponible.' });
  }
});

module.exports = { router, validateReport, canManage, CATEGORIES, STATUSES };
