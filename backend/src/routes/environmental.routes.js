const express = require('express');
const router = express.Router();
const db = require('../config/database');
const { protect } = require('../middleware/auth.middleware');

const CATEGORIES = new Set(['dechets', 'eau', 'biodiversite', 'foret', 'pollution', 'erosion', 'climat', 'autre']);
const STATUSES = new Set(['nouveau', 'en_verification', 'confirme', 'transmis', 'en_cours', 'resolu', 'rejete']);
const PRIVILEGED_ROLES = new Set(['admin', 'administrateur', 'environnement', 'environnementaliste', 'coordinateur_vert', 'relais_vert']);
const normalizeRole = (role) => String(role || '').trim().toLowerCase();
const canManage = (user) => PRIVILEGED_ROLES.has(normalizeRole(user?.role));
const cleanText = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';

function validateReport(body = {}) {
  const title = cleanText(body.title, 180);
  const description = cleanText(body.description, 5000);
  const category = cleanText(body.category, 40).toLowerCase();
  const commune = cleanText(body.commune, 120);
  const locality = cleanText(body.locality, 180) || null;
  const latitude = body.latitude === null || body.latitude === undefined || body.latitude === '' ? null : Number(body.latitude);
  const longitude = body.longitude === null || body.longitude === undefined || body.longitude === '' ? null : Number(body.longitude);
  const clientRequestId = body.clientRequestId || null;
  if (!title || !description || !commune || !CATEGORIES.has(category)) {
    return { error: 'Titre, description, commune et catégorie environnementale valide sont obligatoires.' };
  }
  if ((latitude === null) !== (longitude === null) ||
      (latitude !== null && (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
       !Number.isFinite(longitude) || longitude < -180 || longitude > 180))) {
    return { error: 'Coordonnées GPS invalides ou incomplètes.' };
  }
  if (clientRequestId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(clientRequestId)) {
    return { error: 'clientRequestId doit être un UUID valide.' };
  }
  return { value: { title, description, category, commune, locality, latitude, longitude, clientRequestId } };
}

router.post('/reports', protect, async (req, res) => {
  const validation = validateReport(req.body);
  if (validation.error) return res.status(400).json({ success: false, error: validation.error });
  const report = validation.value;
  try {
    // Une seule instruction SQL atomique : évite les doublons si le mobile
    // renvoie la même requête après une réponse réseau perdue.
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
    return res.status(saved.created ? 201 : 200).json({ success: true, created: saved.created, report: saved });
  } catch (error) {
    console.error('[ENVIRONMENTAL CREATE] ', error.message);
    return res.status(500).json({ success: false, error: 'Enregistrement environnemental indisponible.' });
  }
});
router.get('/reports', protect, async (req, res) => {
  try {
    const values = [];
    const conditions = [];
    if (!canManage(req.user)) {
      values.push(req.user.id);
      conditions.push(\`created_by = $1\`);
    }
    const status = cleanText(req.query.status, 32);
    const category = cleanText(req.query.category, 40).toLowerCase();
    const commune = cleanText(req.query.commune, 120);
    if (status && STATUSES.has(status)) {
      values.push(status); conditions.push(\`status = $\${values.length}\`);
    }
    if (category && CATEGORIES.has(category)) {
      values.push(category); conditions.push(\`category = $\${values.length}\`);
    }
    if (commune) {
      values.push(commune); conditions.push(\`LOWER(commune) = LOWER($\${values.length})\`);
    }
    values.push(Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 50, 1), 100));
    const where = conditions.length ? \`WHERE \${conditions.join(' AND ')}\` : '';
    const result = await db.query(
      \`SELECT id, created_by, title, description, category, commune, locality,
              latitude, longitude, status, created_at, updated_at
       FROM signal_moi.environmental_reports \${where}
       ORDER BY created_at DESC LIMIT $\${values.length}\`,
      values
    );
    return res.json({ success: true, reports: result.rows });
  } catch (error) {
    console.error('[ENVIRONMENTAL LIST] ', error.message);
    return res.status(500).json({ success: false, error: 'Consultation des alertes indisponible.' });
  }
});

router.patch('/reports/:id/status', protect, async (req, res) => {
  if (!canManage(req.user)) return res.status(403).json({ success: false, error: 'Accès réservé aux responsables Signal-Moi Vert.' });
  const status = cleanText(req.body.status, 32);
  const comment = cleanText(req.body.comment, 1000) || null;
  if (!STATUSES.has(status)) return res.status(400).json({ success: false, error: 'Statut environnemental invalide.' });
  try {
    // Mise à jour et journalisation dans une même instruction atomique.
    const result = await db.query(
      `WITH previous AS (
         SELECT id, status FROM signal_moi.environmental_reports
         WHERE id = $1 FOR UPDATE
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
      [req.params.id, status, req.user.id, comment]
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
    const report = await db.query(
      'SELECT created_by FROM signal_moi.environmental_reports WHERE id = $1',
      [req.params.id]
    );
    if (!report.rows[0]) return res.status(404).json({ success: false, error: 'Alerte environnementale introuvable.' });
    if (!canManage(req.user) && String(report.rows[0].created_by) !== String(req.user.id)) {
      return res.status(403).json({ success: false, error: 'Accès non autorisé.' });
    }
    const events = await db.query(
      \`SELECT id, previous_status, new_status, comment, created_at
       FROM signal_moi.environmental_report_events
       WHERE report_id = $1 ORDER BY created_at ASC\`,
      [req.params.id]
    );
    return res.json({ success: true, events: events.rows });
  } catch (error) {
    console.error('[ENVIRONMENTAL EVENTS] ', error.message);
    return res.status(500).json({ success: false, error: 'Historique indisponible.' });
  }
});

module.exports = { router, validateReport, canManage, CATEGORIES, STATUSES };
