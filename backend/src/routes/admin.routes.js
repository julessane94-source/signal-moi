// backend/src/routes/admin.routes.js
const express = require('express');
const router = express.Router();
const db = require('../config/database');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
const SiteConfig = require('../models/SiteConfig');
const { sendEmail } = require('../services/email.service');
const multer = require('multer');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const fs = require('fs');
const { getCompleteStatistics, sendStatisticsExport } = require('../utils/statisticsReport');
const { persistHomePageImages, storeOptimizedImage } = require('../utils/imageStorage');
const { validatePassword } = require('../utils/passwordPolicy');

const buildLogoUrl = (logoRecord) => {
  if (!logoRecord?.logo_data) return null;
  const version = logoRecord.updated_at ? new Date(logoRecord.updated_at).getTime() : Date.now();
  return `/uploads/logo?v=${version}`;
};

// Configuration multer pour le logo
const logoStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadPath = path.join(__dirname, '..', '..', 'uploads', 'logos');
    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, { recursive: true });
    }
    cb(null, uploadPath);
  },
  filename: (req, file, cb) => {
    const uniqueName = `logo-${uuidv4()}${path.extname(file.originalname)}`;
    cb(null, uniqueName);
  }
});

const logoFilter = (req, file, cb) => {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Type de fichier non supporté. Accepte: JPEG, PNG, WebP, GIF'), false);
  }
};

const uploadLogo = multer({
  storage: logoStorage,
  fileFilter: logoFilter,
  limits: {
    fileSize: 5242880 // 5MB
  }
});

const slideshowStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadPath = path.join(__dirname, '..', '..', 'uploads', 'slideshow');
    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, { recursive: true });
    }
    cb(null, uploadPath);
  },
  filename: (req, file, cb) => {
    const uniqueName = `slideshow-${uuidv4()}${path.extname(file.originalname)}`;
    cb(null, uniqueName);
  }
});

const slideshowFilter = (req, file, cb) => {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Type de fichier non supporté. Accepte: JPEG, PNG, WebP, GIF'), false);
  }
};

const uploadSlideshowImages = multer({
  storage: slideshowStorage,
  fileFilter: slideshowFilter,
  limits: {
    fileSize: 5242880 // 5MB
  }
});

const buildVerificationInfo = (signalement, fichiers = []) => {
  const reasons = [];
  let score = 100;
  const fileCount = Array.isArray(fichiers) ? fichiers.length : Number(signalement.file_count || 0);
  const hasGps = signalement.latitude !== null && signalement.latitude !== undefined && signalement.longitude !== null && signalement.longitude !== undefined;
  const duplicateCount = Number(signalement.recent_same_user_count || 0);
  const createdAt = signalement.user_created_at ? new Date(signalement.user_created_at).getTime() : null;
  const accountAgeHours = createdAt ? Math.max(0, (Date.now() - createdAt) / 36e5) : null;

  if (!hasGps) {
    score -= 25;
    reasons.push('Localisation GPS absente ou incomplete');
  }
  if (fileCount === 0) {
    score -= 20;
    reasons.push('Aucune preuve jointe');
  }
  if (duplicateCount >= 3) {
    score -= 25;
    reasons.push('Plusieurs signalements recents depuis ce compte');
  } else if (duplicateCount >= 2) {
    score -= 10;
    reasons.push('Signalements rapproches depuis ce compte');
  }
  if (accountAgeHours !== null && accountAgeHours < 24) {
    score -= 15;
    reasons.push('Compte cree recemment');
  }
  if (signalement.statut === 'fausse_alerte') {
    score = Math.min(score, 20);
    reasons.push('Dossier marque comme fausse alerte');
  }

  const safeScore = Math.max(0, Math.min(100, score));
  return {
    score: safeScore,
    niveau: safeScore >= 75 ? 'fiable' : safeScore >= 45 ? 'a_verifier' : 'suspect',
    raisons: reasons.length ? reasons : ['Aucun signal faible majeur detecte'],
    preuves: fileCount,
    gps: hasGps,
    doublonsRecents: duplicateCount,
    compteRecent: accountAgeHours !== null && accountAgeHours < 24
  };
};

// ? Middleware d'authentification admin
const authMiddleware = async (req, res, next) => {
    try {
        const token = req.headers.authorization?.replace('Bearer ', '');
        if (!token) {
            return res.status(401).json({ error: 'Token d\'authentification manquant' });
        }
        if (!process.env.JWT_SECRET) {
            return res.status(503).json({ error: 'Service d’authentification non configuré' });
        }
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        
        // Toujours relire le rôle et l'état du compte : un JWT reste valide
        // après la désactivation d'un compte tant qu'il n'est pas vérifié en base.
        const userResult = await db.query(
            'SELECT id, role, is_active FROM signal_moi.users WHERE id = $1',
            [decoded.id]
        );
        const user = (userResult.rows || [])[0];
        if (user && ['admin', 'administrateur'].includes(String(user.role || '').trim().toLowerCase()) && user.is_active !== false) {
            req.user = { id: user.id, role: 'admin' };
            return next();
        }
        
        return res.status(403).json({ error: 'Accès administrateur requis' });
    } catch (err) {
        return res.status(401).json({ error: 'Token invalide', details: err.message });
    }
};

// --- Routes de test (à conserver pour le débogage) ---
const normalizeSignalementTypes = (types) => Array.isArray(types)
  ? [...new Set(types.map((type) => String(type || '').trim()).filter(Boolean))]
  : [];

const validateSignalementTypes = async (types) => {
  if (types.length === 0) return true;
  const result = await db.query(
    'SELECT code FROM signal_moi.signalement_types WHERE est_actif = true AND code = ANY($1::text[])',
    [types]
  );
  return result.rows.length === types.length;
};

const replaceCollaboratorSignalementTypes = async (collaboratorId, types) => {
  await db.query('DELETE FROM signal_moi.collaborator_signalement_types WHERE collaborator_id = $1', [collaboratorId]);
  for (const typeCode of types) {
    await db.query(
      'INSERT INTO signal_moi.collaborator_signalement_types (collaborator_id, type_code) VALUES ($1, $2) ON CONFLICT (collaborator_id, type_code) DO NOTHING',
      [collaboratorId, typeCode]
    );
  }
};

const policeRoles = ['commissariat', 'police', 'policier', 'gendarmerie', 'force_ordre'];
const replacePoliceSignalementTypes = async (recipientId, types) => {
  await db.query('DELETE FROM signal_moi.police_signalement_types WHERE recipient_id = $1', [recipientId]);
  for (const typeCode of types) {
    await db.query(
      'INSERT INTO signal_moi.police_signalement_types (recipient_id, type_code) VALUES ($1, $2) ON CONFLICT (recipient_id, type_code) DO NOTHING',
      [recipientId, typeCode]
    );
  }
};

const savePoliceStationLocation = async (commissariatId, latitude, longitude) => {
  if (latitude === '' || latitude === null || latitude === undefined || longitude === '' || longitude === null || longitude === undefined) return;
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) throw new Error('Coordonnees du commissariat invalides');
  await db.query(
    `INSERT INTO signal_moi.police_station_locations (commissariat_id, latitude, longitude, updated_at)
     VALUES ($1, $2, $3, NOW())
     ON CONFLICT (commissariat_id) DO UPDATE SET latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude, updated_at = NOW()`,
    [commissariatId, lat, lng]
  );
};

router.get('/test-db', authMiddleware, async (req, res) => {
  try {
    const result = await db.query('SELECT NOW() as now');
    res.json({ success: true, time: result.rows[0].now });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// --- Gestion des utilisateurs ---
// GET /api/admin/users - Récupére la liste de tous les utilisateurs actifs (protégé)
router.get('/users', authMiddleware, async (req, res) => {
  try {
    const result = await db.query(`
      SELECT u.id, u.prenom, u.nom, u.email, u.telephone, u.ville, u.quartier, u.role, u.is_active, u.terms_accepted_version, u.terms_accepted_at,
        CASE WHEN LOWER(u.role) IN ('commissariat', 'police', 'policier', 'gendarmerie', 'force_ordre')
          THEN COALESCE((SELECT ARRAY_AGG(pst.type_code ORDER BY pst.type_code) FROM signal_moi.police_signalement_types pst WHERE pst.recipient_id = u.id), '{}')
          ELSE COALESCE((SELECT ARRAY_AGG(cst.type_code ORDER BY cst.type_code) FROM signal_moi.collaborator_signalement_types cst WHERE cst.collaborator_id = u.id), '{}') END AS signalement_types,
        psl.latitude AS station_latitude, psl.longitude AS station_longitude
      FROM signal_moi.users u
      LEFT JOIN signal_moi.police_station_locations psl ON psl.commissariat_id = u.id
      ORDER BY u.created_at DESC
    `);
    res.json(result.rows);
  } catch (err) {
    // La liste des utilisateurs doit rester disponible tant que la migration
    // d'attribution aux collaborateurs n'a pas encore ete appliquee.
    if (err.code === '42P01' || String(err.message || '').includes('signalement_types') || String(err.message || '').includes('police_station_locations')) {
      try {
        const fallback = await db.query(`
          SELECT id, prenom, nom, email, telephone, ville, quartier, role, is_active, terms_accepted_version, terms_accepted_at,
            '{}'::text[] AS signalement_types
          FROM signal_moi.users
          ORDER BY created_at DESC
        `);
        return res.json(fallback.rows);
      } catch (fallbackErr) {
        console.error('[ADMIN GET /users] Erreur fallback:', fallbackErr);
      }
    }
    console.error('[ADMIN GET /users] Erreur:', err);
    res.status(500).json({ error: 'Erreur serveur', details: err.message });
  }
});

// POST /api/admin/users - Crée un nouvel utilisateur (protégé)
router.get('/signalement-types', authMiddleware, async (req, res) => {
  try {
    const result = await db.query('SELECT code, label, description, icon, color FROM signal_moi.signalement_types WHERE est_actif = true ORDER BY order_index ASC, label ASC');
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Impossible de charger les types de signalement' });
  }
});

router.post('/users', authMiddleware, async (req, res) => {
  const { prenom, nom, email, telephone, password, ville, quartier, role, signalementTypes, stationLatitude, stationLongitude } = req.body;
  const cleanedUser = {
    prenom: String(prenom || '').trim(),
    nom: String(nom || '').trim(),
    email: String(email || '').trim().toLowerCase(),
    telephone: String(telephone || '').trim(),
    password: String(password || ''),
    ville: String(ville || 'Sedhiou').trim() || 'Sedhiou',
    quartier: String(quartier || 'Non renseigne').trim() || 'Non renseigne',
    role: String(role || 'citoyen').trim() || 'citoyen'
  };

  const vertRoles = ['environnement', 'environnementaliste', 'coordinateur_vert', 'relais_vert', 'sante', 'responsable_sante', 'agent_sante', 'relais_sante'];
  const scopedVertRoles = ['environnementaliste', 'coordinateur_vert', 'relais_vert', 'responsable_sante', 'agent_sante', 'relais_sante'];
  const allowedCreationRoles = ['admin', 'citoyen', 'collaborateur', 'commissariat', ...vertRoles];
  if (!allowedCreationRoles.includes(cleanedUser.role.toLowerCase())) {
    return res.status(400).json({ error: 'Rôle non autorisé pour la création de compte.' });
  }
  if (scopedVertRoles.includes(cleanedUser.role.toLowerCase()) && ['non renseigne', 'non renseigné', '-', '—'].includes(cleanedUser.quartier.toLowerCase())) {
    return res.status(400).json({ error: 'Une commune ou zone d’affectation est obligatoire pour un compte Signal-Moi Vert.' });
  }

  // Validation basique des champs obligatoires
  if (!cleanedUser.prenom || !cleanedUser.nom || !cleanedUser.email || !cleanedUser.telephone || !cleanedUser.password) {
    return res.status(400).json({ error: 'Tous les champs sont requis' });
  }
  const passwordCheck = validatePassword(cleanedUser.password);
  if (!passwordCheck.valid) return res.status(400).json({ error: passwordCheck.message });

  if (['police', 'policier', 'gendarmerie', 'force_ordre'].includes(cleanedUser.role.toLowerCase())) {
    return res.status(403).json({ error: 'Creez d abord un compte commissariat. Les agents doivent etre crees par le commissariat.' });
  }

  const selectedTypes = normalizeSignalementTypes(signalementTypes);
  if (!['collaborateur', 'commissariat'].includes(cleanedUser.role.toLowerCase()) && selectedTypes.length > 0) {
    return res.status(400).json({ error: 'Les types de signalement sont réservés aux collaborateurs et commissariats' });
  }
  try {
    if (!(await validateSignalementTypes(selectedTypes))) {
      return res.status(400).json({ error: 'Un ou plusieurs types de signalement sont invalides' });
    }
    const duplicateRes = await db.query(
      `SELECT id, email, telephone
       FROM signal_moi.users
       WHERE LOWER(email) = LOWER($1)
          OR REPLACE(COALESCE(telephone, ''), ' ', '') = $2
       LIMIT 1`,
      [cleanedUser.email, cleanedUser.telephone.replace(/\s+/g, '')]
    );
    if (duplicateRes.rows.length > 0) {
      const existingUser = duplicateRes.rows[0];
      if (String(existingUser.email || '').trim().toLowerCase() === cleanedUser.email) {
        return res.status(400).json({ error: 'Cet email est deja utilise' });
      }
      return res.status(400).json({ error: 'Ce numero de telephone est deja utilise' });
    }

    const hashed = await bcrypt.hash(cleanedUser.password, 12);
    const insertQuery = `
      INSERT INTO signal_moi.users (prenom, nom, email, telephone, password, ville, quartier, role, is_active, email_verified)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING id, prenom, nom, email, role
    `;
    const values = [
      cleanedUser.prenom,
      cleanedUser.nom,
      cleanedUser.email,
      cleanedUser.telephone,
      hashed,
      cleanedUser.ville,
      cleanedUser.quartier,
      cleanedUser.role,
      true,
      true
    ];
    const result = await db.query(insertQuery, values);
    if (cleanedUser.role.toLowerCase() === 'collaborateur') {
      await replaceCollaboratorSignalementTypes(result.rows[0].id, selectedTypes);
      result.rows[0].signalement_types = selectedTypes;
    }
    if (cleanedUser.role.toLowerCase() === 'commissariat') {
      await replacePoliceSignalementTypes(result.rows[0].id, selectedTypes);
      await savePoliceStationLocation(result.rows[0].id, stationLatitude, stationLongitude);
      result.rows[0].signalement_types = selectedTypes;
    }
    console.log('[ADMIN POST /users] Utilisateur créé:', result.rows[0]);
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('[ADMIN POST /users] Erreur SQL:', err);
    res.status(500).json({ error: 'Erreur lors de la création', details: err.message });
  }
});

// PUT /api/admin/users/:id - Met � jour un utilisateur
router.put('/users/:id/signalement-types', authMiddleware, async (req, res) => {
  const collaboratorId = req.params.id;
  const types = normalizeSignalementTypes(req.body.signalementTypes);
  try {
    const userResult = await db.query('SELECT id, role FROM signal_moi.users WHERE id = $1', [collaboratorId]);
    if (userResult.rows.length === 0) return res.status(404).json({ error: 'Utilisateur introuvable' });
    const role = String(userResult.rows[0].role).toLowerCase();
    if (role !== 'collaborateur' && !policeRoles.includes(role)) {
      return res.status(400).json({ error: 'Cet utilisateur ne peut pas recevoir de signalements' });
    }
    if (!(await validateSignalementTypes(types))) {
      return res.status(400).json({ error: 'Un ou plusieurs types de signalement sont invalides' });
    }
    if (role === 'collaborateur') await replaceCollaboratorSignalementTypes(collaboratorId, types);
    else await replacePoliceSignalementTypes(collaboratorId, types);
    res.json({ success: true, collaboratorId, signalementTypes: types });
  } catch (err) {
    console.error('[ADMIN PUT /users/:id/signalement-types] Erreur:', err);
    res.status(500).json({ error: 'Erreur lors de la mise à jour des types de signalement' });
  }
});

router.put('/users/:id', authMiddleware, async (req, res) => {
  const { id } = req.params;
  const { prenom, nom, email, telephone, ville, quartier, role, is_active, stationLatitude, stationLongitude } = req.body;
  try {
    if (role !== undefined) {
      const normalizedRole = String(role).trim().toLowerCase();
      const allowedRoles = ['admin', 'citoyen', 'collaborateur', ...policeRoles, 'environnement', 'environnementaliste', 'coordinateur_vert', 'relais_vert', 'sante', 'responsable_sante', 'agent_sante', 'relais_sante'];
      if (!allowedRoles.includes(normalizedRole)) return res.status(400).json({ error: 'Role non autorisé' });
      const current = await db.query('SELECT role, quartier FROM signal_moi.users WHERE id = $1', [id]);
      if (!current.rows.length) return res.status(404).json({ error: 'Utilisateur introuvable' });
      const currentRole = String(current.rows[0].role || '').trim().toLowerCase();
      const nextQuartier = quartier !== undefined ? String(quartier || '').trim() : String(current.rows[0].quartier || '').trim();
      if (['environnementaliste', 'coordinateur_vert', 'relais_vert', 'responsable_sante', 'agent_sante', 'relais_sante'].includes(normalizedRole) && (!nextQuartier || ['non renseigne', 'non renseigné', '-', '—'].includes(nextQuartier.toLowerCase()))) {
        return res.status(400).json({ error: 'Une commune ou zone d’affectation est obligatoire pour ce rôle Vert ou Santé.' });
      }
      if (['admin', 'administrateur'].includes(currentRole) && normalizedRole !== 'admin') {
        const count = await db.query("SELECT COUNT(*)::int AS total FROM signal_moi.users WHERE LOWER(role) IN ('admin', 'administrateur') AND is_active = true");
        if (Number(count.rows[0]?.total || 0) <= 1) return res.status(409).json({ error: 'Impossible de retirer le rôle du dernier administrateur actif.' });
      }
      if (currentRole !== normalizedRole) {
        await db.query('DELETE FROM signal_moi.collaborator_signalement_types WHERE collaborator_id = $1', [id]);
        await db.query('DELETE FROM signal_moi.police_signalement_types WHERE recipient_id = $1', [id]);
      }
    }

    if (role === undefined && quartier !== undefined) {
      const current = await db.query('SELECT role FROM signal_moi.users WHERE id = $1', [id]);
      if (!current.rows.length) return res.status(404).json({ error: 'Utilisateur introuvable' });
      const currentRole = String(current.rows[0].role || '').trim().toLowerCase();
      const nextQuartier = String(quartier || '').trim();
      if (['environnementaliste', 'coordinateur_vert', 'relais_vert', 'responsable_sante', 'agent_sante', 'relais_sante'].includes(currentRole) &&
          (!nextQuartier || ['non renseigne', 'non renseigné', '-', '—'].includes(nextQuartier.toLowerCase()))) {
        return res.status(400).json({ error: 'Un compte Vert ou Santé local doit conserver une commune ou zone d’affectation.' });
      }
    }

    if (is_active === false) {
      const current = await db.query('SELECT role FROM signal_moi.users WHERE id = $1', [id]);
      if (!current.rows.length) return res.status(404).json({ error: 'Utilisateur introuvable' });
      if (['admin', 'administrateur'].includes(String(current.rows[0].role || '').toLowerCase())) {
        const count = await db.query("SELECT COUNT(*)::int AS total FROM signal_moi.users WHERE LOWER(role) IN ('admin', 'administrateur') AND is_active = true");
        if (Number(count.rows[0]?.total || 0) <= 1) return res.status(409).json({ error: 'Impossible de désactiver le dernier administrateur actif.' });
      }
    }

    // Construire dynamiquement la clause SET
    const fields = [];
    const values = [];
    if (prenom !== undefined) { fields.push(`prenom = $${fields.length + 1}`); values.push(prenom) }
    if (nom !== undefined) { fields.push(`nom = $${fields.length + 1}`); values.push(nom) }
    if (email !== undefined) { fields.push(`email = $${fields.length + 1}`); values.push(email) }
    if (telephone !== undefined) { fields.push(`telephone = $${fields.length + 1}`); values.push(telephone) }
    if (ville !== undefined) { fields.push(`ville = $${fields.length + 1}`); values.push(ville) }
    if (quartier !== undefined) { fields.push(`quartier = $${fields.length + 1}`); values.push(quartier) }
    if (role !== undefined) { fields.push(`role = $${fields.length + 1}`); values.push(role) }
    if (is_active !== undefined) { fields.push(`is_active = $${fields.length + 1}`); values.push(is_active) }

    if (fields.length === 0) {
      return res.status(400).json({ error: 'Aucun champ � mettre � jour' });
    }

    const query = `UPDATE signal_moi.users SET ${fields.join(', ')} WHERE id = $${fields.length + 1} RETURNING id, prenom, nom, email, telephone, ville, quartier, role, is_active`;
    values.push(id);
    const result = await db.query(query, values);
    if (String(result.rows[0]?.role || '').toLowerCase() === 'commissariat') {
      await savePoliceStationLocation(id, stationLatitude, stationLongitude);
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error('[ADMIN PUT /users/:id] Erreur:', err);
    res.status(500).json({ error: 'Erreur lors de la mise � jour', details: err.message });
  }
});

// DELETE /api/admin/users/:id - Supprime (ou d�sactive) un utilisateur
// La désactivation est gérée par le handler protégé contre la suppression du dernier administrateur ci-dessous.

// POST /api/admin/users/:id/reset-password - R�initialise le mot de passe d'un utilisateur
router.post('/users/:id/reset-password', authMiddleware, async (req, res) => {
  const { id } = req.params;
  try {
    const password = String(req.body?.password || '');
    const passwordCheck = validatePassword(password);
    if (!passwordCheck.valid) return res.status(400).json({ error: passwordCheck.message });
    const hashed = await bcrypt.hash(password, 12);
    const result = await db.query('UPDATE signal_moi.users SET password = $1 WHERE id = $2 RETURNING id', [hashed, id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Utilisateur introuvable' });
    res.json({ success: true });
  } catch (err) {
    console.error('[ADMIN POST /users/:id/reset-password] Erreur:', err);
    res.status(500).json({ error: 'Erreur lors de la r�initialisation', details: err.message });
  }
});

// PATCH /api/admin/users/:id/role - Change le r�le d'un utilisateur
router.patch('/users/:id/role', authMiddleware, async (req, res) => {
  const { id } = req.params;
  const nextRole = String(req.body?.role || '').trim().toLowerCase();
  const allowedRoles = ['admin', 'citoyen', 'collaborateur', ...policeRoles, 'environnement', 'environnementaliste', 'coordinateur_vert', 'relais_vert'];
  if (!nextRole) return res.status(400).json({ error: 'Role requis' });
  if (!allowedRoles.includes(nextRole)) return res.status(400).json({ error: 'Role non autorisé' });
  try {
    const current = await db.query('SELECT id, role, quartier FROM signal_moi.users WHERE id = $1', [id]);
    if (!current.rows.length) return res.status(404).json({ error: 'Utilisateur introuvable' });
    const currentRole = String(current.rows[0].role || '').trim().toLowerCase();
    if (['environnementaliste', 'coordinateur_vert', 'relais_vert', 'responsable_sante', 'agent_sante', 'relais_sante'].includes(nextRole) && (!String(current.rows[0].quartier || '').trim() || ['non renseigne', 'non renseigné', '-', '—'].includes(String(current.rows[0].quartier || '').trim().toLowerCase()))) {
      return res.status(400).json({ error: 'Attribuez une commune ou zone à ce compte avant de lui donner ce rôle Vert.' });
    }
    if (['admin', 'administrateur'].includes(currentRole) && nextRole !== 'admin') {
      const count = await db.query("SELECT COUNT(*)::int AS total FROM signal_moi.users WHERE LOWER(role) IN ('admin', 'administrateur') AND is_active = true");
      if (Number(count.rows[0]?.total || 0) <= 1) return res.status(409).json({ error: 'Impossible de retirer le rôle du dernier administrateur actif.' });
    }
    const result = await db.query('UPDATE signal_moi.users SET role = $1 WHERE id = $2 RETURNING id, role', [nextRole, id]);
    if (currentRole !== nextRole) {
      await db.query('DELETE FROM signal_moi.collaborator_signalement_types WHERE collaborator_id = $1', [id]);
      await db.query('DELETE FROM signal_moi.police_signalement_types WHERE recipient_id = $1', [id]);
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error('[ADMIN PATCH /users/:id/role] Erreur:', err);
    res.status(500).json({ error: 'Erreur lors du changement de rôle', details: err.message });
  }
});
// PUT /api/admin/users/:id - Modifier les infos d'un utilisateur (admin)
// Le handler PUT /users/:id principal ci-dessus couvre aussi les coordonnées du commissariat.

router.delete('/users/:id', authMiddleware, async (req, res) => {
  const { id } = req.params;
  try {
    // Vérifier que l'admin ne supprime pas le seul admin
    const adminCheck = await db.query("SELECT COUNT(*) AS count FROM signal_moi.users WHERE LOWER(role) IN ('admin', 'administrateur') AND is_active = true");
    const activeAdmins = parseInt(adminCheck.rows[0].count || '0');
    
    const userCheck = await db.query('SELECT role FROM signal_moi.users WHERE id = $1', [id]);
    if (userCheck.rows.length === 0) return res.status(404).json({ error: 'Utilisateur introuvable' });
    const isAdmin = ['admin', 'administrateur'].includes(String(userCheck.rows[0].role || '').toLowerCase());
    
    if (isAdmin && activeAdmins <= 1) {
      return res.status(400).json({ error: 'Impossible de supprimer le dernier administrateur' });
    }

    // Désactiver plutôt que supprimer physiquement
    const result = await db.query('UPDATE signal_moi.users SET is_active = false WHERE id = $1 RETURNING id', [id]);
    res.json({ success: true, message: 'Utilisateur désactivé avec succès' });
  } catch (err) {
    console.error('[ADMIN DELETE /users/:id] Erreur:', err);
    res.status(500).json({ error: 'Erreur lors de la suppression', details: err.message });
  }
});

// Ajoutez cette route apr�s les autres routes GET (par exemple apr�s `/users`)
router.get('/signalements', authMiddleware, async (req, res) => {
  try {
    const result = await db.query(`SELECT s.*, u.prenom AS user_prenom, u.nom AS user_nom, u.telephone AS user_telephone, u.email AS user_email, u.created_at AS user_created_at,
                                          (SELECT COUNT(*)::int FROM signal_moi.signalements sx WHERE sx.user_id = s.user_id AND sx.created_at >= NOW() - INTERVAL '24 hours') AS recent_same_user_count
                                   FROM signal_moi.signalements s
                                   LEFT JOIN signal_moi.users u ON u.id = s.user_id
                                   ORDER BY s.created_at DESC LIMIT 200`);
    const signalementIds = result.rows.map(r => r.id);
    const filesBySignalement = {};

    if (signalementIds.length > 0) {
      const filesResult = await db.query(
        `SELECT id, signalement_id, nom_fichier, chemin, type, taille, mime_type, description, created_at
         FROM signal_moi.fichiers
         WHERE signalement_id = ANY($1::uuid[])
         ORDER BY created_at DESC`,
        [signalementIds]
      );

      filesResult.rows.forEach((f) => {
        if (!filesBySignalement[f.signalement_id]) filesBySignalement[f.signalement_id] = [];
        filesBySignalement[f.signalement_id].push({
          id: f.id,
          signalementId: f.signalement_id,
          nom_fichier: f.nom_fichier,
          chemin: f.chemin,
          type: f.type,
          taille: f.taille,
          mime_type: f.mime_type,
          description: f.description,
          created_at: f.created_at,
          url: `/api/signalements/fichiers/${f.id}`
        });
      });
    }

    const rows = result.rows.map(r => ({
      id: r.id,
      titre: r.titre,
      description: r.description,
      type: r.type,
      statut: r.statut,
      estAnonyme: Boolean(r.est_anonyme),
      localisation: r.localisation,
      latitude: r.latitude !== null ? parseFloat(r.latitude) : null,
      longitude: r.longitude !== null ? parseFloat(r.longitude) : null,
      fichiers: filesBySignalement[r.id] || [],
      verification: buildVerificationInfo(r, filesBySignalement[r.id] || []),
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      author: {
        id: r.user_id,
        prenom: r.user_prenom,
        nom: r.user_nom,
        telephone: r.user_telephone,
        email: r.user_email
      }
    }));
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

router.get('/statistics', authMiddleware, async (req, res) => {
  try {
    const stats = await getCompleteStatistics({ scope: 'admin', userId: req.user.id });
    res.json(stats);
  } catch (err) {
    console.error('[ADMIN GET /statistics] Erreur:', err);
    res.status(500).json({ error: 'Erreur serveur', details: err.message });
  }
});

router.get('/statistics/export', authMiddleware, async (req, res) => {
  try {
    const format = String(req.query.format || 'excel').toLowerCase();
    const stats = await getCompleteStatistics({ scope: 'admin', userId: req.user.id });
    await sendStatisticsExport(res, stats, format === 'pdf' ? 'pdf' : 'excel');
  } catch (err) {
    console.error('[ADMIN GET /statistics/export] Erreur:', err);
    if (!res.headersSent) res.status(500).json({ error: 'Erreur export statistiques', details: err.message });
  }
});

router.get('/site-config', authMiddleware, async (req, res) => {
  try {
    const config = await SiteConfig.getAll();
    const logoRecord = await SiteConfig.getLogoBinary();
    const logoUrl = buildLogoUrl(logoRecord);
    if (logoUrl) {
      config.logoUrl = logoUrl;
      config.logo_url = logoUrl;
    }
    res.json(config);
  } catch (err) {
    console.error('[ADMIN GET /site-config] Erreur:', err);
    res.status(500).json({ error: 'Erreur serveur', details: err.message });
  }
});

// GET /api/admin/campagnes - Récupère toutes les campagnes
router.get('/campagnes', authMiddleware, async (req, res) => {
  try {
    // Récupérer les campagnes avec colonnes explicites (éviter SELECT *)
    const result = await db.query(`
      SELECT 
        c.id, c.titre, c.description, c.type, c.date_debut, c.date_fin, 
        c.lieu, c.capacite_max, c.est_actif, c.image_url, c.created_at, c.updated_at,
        u.id AS creator_id, u.prenom, u.nom, u.email, u.role AS creator_role
      FROM signal_moi.campagnes c
      LEFT JOIN signal_moi.users u ON u.id = c.created_by
      ORDER BY c.date_debut DESC
    `);
    
    // Mapper les résultats
    const campagnes = (result.rows || []).map(c => ({
      id: c.id,
      titre: c.titre,
      description: c.description,
      type: c.type,
      date_debut: c.date_debut,
      date_fin: c.date_fin,
      lieu: c.lieu,
      capacite_max: c.capacite_max,
      est_actif: c.est_actif,
      image_url: c.image_url,
      image: c.image_url,
      created_at: c.created_at,
      updated_at: c.updated_at,
      creator: {
        id: c.creator_id,
        prenom: c.prenom,
        nom: c.nom,
        email: c.email,
        role: c.creator_role
      }
    }));
    
    console.log(`[ADMIN GET /campagnes] Retournant ${campagnes.length} campagnes`);
    res.json(campagnes);
  } catch (err) {
    console.error('[ADMIN GET /campagnes] Erreur:', err);
    res.status(500).json({ error: 'Erreur serveur', details: err.message });
  }
});

router.post('/site-config', authMiddleware, async (req, res) => {
  try {
    const { siteName, contactEmail, contactPhone, address, logoUrl, contactPage, aboutPage, homePage, socialLinks, emergencyPolice, emergencyFire } = req.body;
    const currentConfig = await SiteConfig.getAll();

    const nextSiteName = siteName ?? currentConfig.siteName;
    const nextContactEmail = contactEmail ?? currentConfig.contactEmail;
    const nextContactPhone = contactPhone ?? currentConfig.contactPhone;
    const nextAddress = address ?? currentConfig.address;

    if (!nextSiteName || !nextContactEmail || !nextContactPhone || !nextAddress) {
      return res.status(400).json({ error: 'Les champs de base (siteName, contactEmail, contactPhone, address) sont requis' });
    }

    const tasks = [
      SiteConfig.set('siteName', nextSiteName),
      SiteConfig.set('contactEmail', nextContactEmail),
      SiteConfig.set('contactPhone', nextContactPhone),
      SiteConfig.set('address', nextAddress)
    ];

    if (logoUrl !== undefined) tasks.push(SiteConfig.set('logoUrl', logoUrl));
    if (emergencyPolice !== undefined) tasks.push(SiteConfig.set('emergency_police', emergencyPolice));
    if (emergencyFire !== undefined) tasks.push(SiteConfig.set('emergency_fire', emergencyFire));

    if (contactPage !== undefined) tasks.push(SiteConfig.set('contact_page', JSON.stringify(contactPage)));
    if (aboutPage !== undefined) tasks.push(SiteConfig.set('about_page', JSON.stringify(aboutPage)));
    if (homePage !== undefined) tasks.push(SiteConfig.set('home_page', JSON.stringify(homePage)));
    // Supporter un objet de liens sociaux (facebook, twitter, instagram, whatsapp, etc.)
    if (socialLinks !== undefined) {
      try {
        tasks.push(SiteConfig.set('social_links', JSON.stringify(socialLinks)));
      } catch (e) {
        console.warn('[ADMIN POST /site-config] socialLinks non JSONifiable', e);
      }
    }

    await Promise.all(tasks);
    res.json({ success: true });
  } catch (err) {
    console.error('[ADMIN POST /site-config] Erreur:', err);
    res.status(500).json({ error: 'Erreur lors de la sauvegarde', details: err.message });
  }
});

// Publie une version mobile et informe tous les comptes actifs.
// L'APK est déployé par le site web ; cette route centralise l'annonce et évite
// d'envoyer des messages manuels à chaque utilisateur.
router.post('/mobile-release', authMiddleware, async (req, res) => {
  try {
    const version = String(req.body?.version || '').trim();
    const notes = String(req.body?.notes || 'Une nouvelle version de Signal-Moi est disponible.').trim();
    const apkUrl = String(req.body?.apkUrl || `https://signal-moi.sn/downloads/signal-moi.apk?v=${version}`).trim();
    if (!/^\d+\.\d+\.\d+(?:[-+][a-z0-9.-]+)?$/i.test(version)) {
      return res.status(400).json({ error: 'Indiquez une version au format 0.0.0.' });
    }

    const previousRelease = await SiteConfig.get('mobile_release');
    const previousVersion = previousRelease ? JSON.parse(previousRelease)?.version : null;
    if (previousVersion === version) {
      return res.status(409).json({ error: 'Cette version a déjà été publiée.' });
    }

    const release = { version, notes, apkUrl, publishedAt: new Date().toISOString() };
    await SiteConfig.set('mobile_release', JSON.stringify(release));
    const notification = {
      type: 'mobile_update',
      titre: `Mise à jour Signal-Moi ${version}`,
      message: `${notes} Téléchargez la nouvelle version pour en profiter.`,
      lien: apkUrl
    };
    const result = await db.query(
      `INSERT INTO signal_moi.notifications (id, user_id, type, titre, message, lien, est_lu, created_at)
       SELECT gen_random_uuid(), id, $1, $2, $3, $4, false, NOW()
       FROM signal_moi.users WHERE is_active IS DISTINCT FROM false`,
      [notification.type, notification.titre, notification.message, notification.lien]
    );

    global.io?.emit('mobile_update_available', { ...notification, version, apkUrl });
    res.json({ success: true, release, notifiedUsers: result.rowCount || 0 });
  } catch (err) {
    console.error('[ADMIN POST /mobile-release] Erreur:', err);
    res.status(500).json({ error: 'Publication de la mise à jour impossible.' });
  }
});

// PUT /api/admin/site-config/slideshow-images - Téléversement des images du diaporama de la page d'accueil
router.put('/site-config/slideshow-images', authMiddleware, uploadSlideshowImages.array('images', 10), async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ error: 'Aucun fichier n\'a été téléchargé' });
    }

    const currentConfig = await SiteConfig.getAll();
    const homePage = typeof currentConfig.home_page === 'string' ? JSON.parse(currentConfig.home_page) : (currentConfig.home_page || {});
    const persistedHomePage = await persistHomePageImages(homePage, { uploadedBy: req.user.id });
    const existingImages = Array.isArray(persistedHomePage.homePage.images) ? persistedHomePage.homePage.images.filter(Boolean) : [];

    const uploadedImages = await Promise.all(req.files.map(async (file) => {
      const buffer = await fs.promises.readFile(file.path);
      return storeOptimizedImage({
        buffer,
        originalName: file.originalname || file.filename,
        folder: 'slideshow',
        uploadedBy: req.user.id
      });
    }));

    const nextImages = [...existingImages, ...uploadedImages];
    persistedHomePage.homePage.images = nextImages;

    await SiteConfig.set('home_page', JSON.stringify(persistedHomePage.homePage));

    req.files.forEach((file) => {
      try {
        if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
      } catch (e) {
        console.warn('⚠️  Impossible de supprimer l\'image temporaire:', e.message);
      }
    });

    res.json({ success: true, message: 'Images du diaporama enregistrées', images: nextImages });
  } catch (err) {
    console.error('[ADMIN PUT /site-config/slideshow-images] Erreur:', err);
    req.files?.forEach((file) => {
      try {
        if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
      } catch (e) {
        console.warn('⚠️  Impossible de nettoyer l\'image temporaire:', e.message);
      }
    });
    res.status(500).json({ error: 'Erreur lors de l\'upload des images du diaporama', details: err.message });
  }
});

// PUT /api/admin/site-config/logo - Upload et changement du logo (stocké en BD pour éviter perte au redéploiement)
router.put('/site-config/logo', authMiddleware, uploadLogo.single('logo'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Aucun fichier n\'a été téléchargé' });
    }

    // Lire le fichier en tant que buffer
    const logoBuffer = fs.readFileSync(req.file.path);
    const filename = req.file.filename;

    // Sauvegarder le logo en tant que données binaires dans la base de données
    await SiteConfig.setLogoBinary(logoBuffer, filename);
    const logoRecord = await SiteConfig.getLogoBinary();
    const nextLogoUrl = buildLogoUrl(logoRecord) || `/uploads/logo?v=${Date.now()}`;

    // Supprimer le fichier local après sauvegarde en BD
    try {
      if (fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
    } catch (e) {
      console.warn('⚠️  Impossible de supprimer le fichier local:', e.message);
    }

    res.json({
      success: true,
      message: 'Logo changé avec succès',
      logoUrl: nextLogoUrl
    });
  } catch (err) {
    console.error('[ADMIN PUT /site-config/logo] Erreur:', err);
    // Supprimer le fichier uploadé en cas d'erreur
    try {
      if (req.file && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
    } catch (e) {
      console.warn('⚠️  Impossible de nettoyer le fichier temporaire:', e.message);
    }
    res.status(500).json({ error: 'Erreur lors du changement du logo', details: err.message });
  }
});

// DELETE /api/admin/signalements/:id - Supprimer un signalement et notifier l'auteur
router.delete('/signalements/:id', authMiddleware, async (req, res) => {
  const { id } = req.params;
  const { reason } = req.body; // Raison de la suppression
  
  try {
    // Récupérer les infos du signalement et de l'auteur
    const signalementsResult = await db.query(
      `SELECT s.id, s.titre, u.email, u.prenom, u.nom 
       FROM signal_moi.signalements s
       LEFT JOIN signal_moi.users u ON u.id = s.user_id
       WHERE s.id = $1`,
      [id]
    );
    
    if (signalementsResult.rows.length === 0) {
      return res.status(404).json({ error: 'Signalement introuvable' });
    }
    
    const signalement = signalementsResult.rows[0];
    
    // Supprimer le signalement
    await db.query('DELETE FROM signal_moi.signalements WHERE id = $1', [id]);
    
    // Envoyer une notification à l'auteur si email existe
    if (signalement.email) {
      try {
        await sendEmail({
          to: signalement.email,
          subject: '⚠️ Votre signalement a été supprimé',
          template: 'signalement-deleted',
          data: {
            name: `${signalement.prenom} ${signalement.nom}`,
            titre: signalement.titre,
            reason: reason || 'Non spécifiée',
            contactEmail: process.env.CONTACT_EMAIL || 'admin@signal-moi.com'
          }
        });
      } catch (emailErr) {
        console.error('[DELETE /signalements/:id] Erreur notification email:', emailErr);
        // Ne pas bloquer la suppression si l'email échoue
      }
    }
    
    res.json({ success: true, message: 'Signalement supprimé et notification envoyée' });
  } catch (err) {
    console.error('[ADMIN DELETE /signalements/:id] Erreur:', err);
    res.status(500).json({ error: 'Erreur lors de la suppression', details: err.message });
  }
});

// DELETE /api/admin/campagnes/:id - Supprimer une campagne et notifier les inscrits
router.delete('/campagnes/:id', authMiddleware, async (req, res) => {
  const { id } = req.params;
  const { reason } = req.body; // Raison de la suppression
  
  try {
    // Récupérer la campagne
    const campaigneResult = await db.query(
      'SELECT id, titre FROM signal_moi.campagnes WHERE id = $1',
      [id]
    );
    
    if (campaigneResult.rows.length === 0) {
      return res.status(404).json({ error: 'Campagne introuvable' });
    }
    
    const campagne = campaigneResult.rows[0];
    
    // Récupérer les emails des utilisateurs inscrits
    const inscritResult = await db.query(
      `SELECT DISTINCT u.email, u.prenom, u.nom
       FROM signal_moi.inscriptions_campagnes ic
       JOIN signal_moi.users u ON u.id = ic.user_id
       WHERE ic.campagne_id = $1`,
      [id]
    );
    
    const inscrits = inscritResult.rows || [];
    
    // Supprimer la campagne (supprimera aussi les inscriptions via CASCADE)
    await db.query('DELETE FROM signal_moi.campagnes WHERE id = $1', [id]);
    
    // Envoyer une notification à tous les inscrits
    const notificationPromises = inscrits.map(inscrit => 
      sendEmail({
        to: inscrit.email,
        subject: '⚠️ Une campagne a été supprimée',
        template: 'campagne-deleted',
        data: {
          name: `${inscrit.prenom} ${inscrit.nom}`,
          titre: campagne.titre,
          reason: reason || 'Non spécifiée',
          contactEmail: process.env.CONTACT_EMAIL || 'admin@signal-moi.com'
        }
      }).catch(err => {
        console.error(`[DELETE /campagnes/:id] Erreur notification email pour ${inscrit.email}:`, err);
        // Ne pas bloquer si une notification échoue
      })
    );
    
    await Promise.all(notificationPromises);
    
    res.json({ 
      success: true, 
      message: `Campagne supprimée et ${inscrits.length} notification(s) envoyée(s)` 
    });
  } catch (err) {
    console.error('[ADMIN DELETE /campagnes/:id] Erreur:', err);
    res.status(500).json({ error: 'Erreur lors de la suppression', details: err.message });
  }
});

module.exports = router;



