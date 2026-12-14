const express = require('express');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const rateLimit = require('express-rate-limit');
const db = require('../config/database');

const router = express.Router();
const clean = (value, max = 3000) => String(value ?? '').trim().slice(0, max);
const categories = ['achat_voix','intimidation','violence','entrave_participation','acces_bureau_vote','desinformation','pression','autre'];
// Seuls les administrateurs existants sont habilités. Les rôles électoraux dédiés ne sont pas encore provisionnés dans l'administration.
const managers = ['admin','administrateur'];

const key = () => {
  if (!process.env.JWT_SECRET) throw new Error('Chiffrement indisponible');
  return Buffer.from(crypto.hkdfSync('sha256', Buffer.from(process.env.JWT_SECRET, 'utf8'),
    Buffer.from('signal-moi-women-election-v1'), Buffer.from('confidential-election-report'), 32));
};
const seal = value => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const encrypted = Buffer.concat([cipher.update(String(value), 'utf8'), cipher.final()]);
  return [iv.toString('base64'), cipher.getAuthTag().toString('base64'), encrypted.toString('base64')].join('.');
};
const open = value => {
  const [iv, tag, data] = String(value).split('.');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64'));
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8');
};

const auth = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
    if (!token || !process.env.JWT_SECRET) return res.status(401).json({ error: 'Connexion requise.' });
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const result = await db.query('SELECT id, role, is_active FROM signal_moi.users WHERE id = $1', [decoded.id]);
    const user = result.rows[0];
    if (!user || user.is_active === false) return res.status(401).json({ error: 'Compte inactif.' });
    req.user = { id: user.id, role: String(user.role || '').toLowerCase() };
    next();
  } catch (_) { return res.status(401).json({ error: 'Session invalide.' }); }
};
const requireManager = (req, res, next) => managers.includes(req.user.role)
  ? next() : res.status(403).json({ error: 'Accès réservé aux personnes habilitées.' });

const intakeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: 'draft-7', legacyHeaders: false,
  message: { error: 'Trop de tentatives. Réessayez plus tard.' }
});

router.post('/reports', intakeLimiter, async (req, res) => {
  const category = clean(req.body.category, 60);
  const commune = clean(req.body.commune, 120);
  const details = clean(req.body.details, 4000);
  const location = clean(req.body.location_description, 300);
  if (!categories.includes(category) || !commune || details.length < 20) {
    return res.status(400).json({ error: 'Catégorie, commune et description (20 caractères minimum) obligatoires.' });
  }
  if (!process.env.JWT_SECRET) return res.status(503).json({ error: 'Canal temporairement indisponible.' });
  try {
    let userId = null;
    const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
    if (token) {
      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const user = await db.query('SELECT id, is_active FROM signal_moi.users WHERE id = $1', [decoded.id]);
        if (!user.rows[0] || user.rows[0].is_active === false) return res.status(401).json({ error: 'Session invalide.' });
        userId = user.rows[0].id;
      } catch (_) { return res.status(401).json({ error: 'Session invalide.' }); }
    }
    const reference = 'EL-' + crypto.randomBytes(6).toString('hex').toUpperCase();
    await db.query(
      'INSERT INTO signal_moi.women_election_reports (id, reference_code, category, commune, location_description, incident_date, details_ciphertext, reporter_user_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
      [uuidv4(), reference, category, commune, location || null, req.body.incident_date || null, seal(details), userId]
    );
    res.status(201).json({ message: 'Signalement enregistré. Il sera examiné par une équipe habilitée.', reference_code: reference });
  } catch (error) {
    console.error('[WOMEN ELECTION INTAKE]', error.message);
    res.status(503).json({ error: 'Le canal est momentanément indisponible. Aucun détail n’a été transmis.' });
  }
});

router.get('/reports', auth, requireManager, async (req, res) => {
  try {
    const result = await db.query(
      'SELECT id, reference_code, category, commune, location_description, incident_date, details_ciphertext, status, review_note, created_at FROM signal_moi.women_election_reports ORDER BY created_at DESC LIMIT 300'
    );
    res.set('Cache-Control', 'no-store');
    await db.query(
      "INSERT INTO signal_moi.women_election_report_audit (report_id, actor_user_id, action, metadata) SELECT id, $1, 'consultation_lot', jsonb_build_object('count', $2::int) FROM signal_moi.women_election_reports WHERE id = ANY($3::uuid[])",
      [req.user.id, result.rows.length, result.rows.map(row => row.id)]
    );
    res.json(result.rows.map(row => ({
      ...row, details: open(row.details_ciphertext), details_ciphertext: undefined
    })));
  } catch (error) {
    console.error('[WOMEN ELECTION ACCESS]', error.message);
    res.status(503).json({ error: 'Dossiers indisponibles.' });
  }
});

router.patch('/reports/:id', auth, requireManager, async (req, res) => {
  const allowed = ['recu','verification','confirme','non_confirme','transmis','clos'];
  const status = clean(req.body.status, 30);
  if (!allowed.includes(status)) return res.status(400).json({ error: 'Statut invalide.' });
  try {
    const result = await db.query(
      'UPDATE signal_moi.women_election_reports SET status=$1, review_note=$2, reviewed_by=$3, updated_at=NOW() WHERE id=$4 RETURNING id, reference_code, status',
      [status, clean(req.body.review_note, 1000) || null, req.user.id, req.params.id]
    );
    if (!result.rows.length) return res.status(404).json({ error: 'Signalement introuvable.' });
    await db.query(
      'INSERT INTO signal_moi.women_election_report_audit (report_id, actor_user_id, action, metadata) VALUES ($1,$2,$3,$4::jsonb)',
      [result.rows[0].id, req.user.id, 'changement_statut', JSON.stringify({ status })]
    );
    res.set('Cache-Control', 'no-store');
    res.json(result.rows[0]);
  } catch (error) {
    console.error('[WOMEN ELECTION UPDATE]', error.message);
    res.status(500).json({ error: 'Mise à jour impossible.' });
  }
});

module.exports = router;