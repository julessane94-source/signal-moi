// backend/src/routes/law-enforcement.routes.js
// Dashboard pour Police et Gendarmerie

const express = require('express');
const router = express.Router();
const db = require('../config/database');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
const { v4: uuidv4 } = require('uuid');
const FollowedCase = require('../models/FollowedCase');
const { validatePassword } = require('../utils/passwordPolicy');
const { sendStatisticsExport } = require('../utils/statisticsReport');

const normalizeRole = (role) => String(role || '').trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
const isCommissariatRole = (role) => ['commissariat', 'compte commissariat'].includes(normalizeRole(role));
const lawRoles = ['commissariat', 'compte commissariat', 'police', 'policier', 'gendarmerie', 'force ordre'];

// Middleware d'authentification police/gendarmerie
const authMiddleware = async (req, res, next) => {
    try {
        const token = req.headers.authorization?.replace('Bearer ', '');
        if (!token) {
            return res.status(401).json({ error: 'Token d\'authentification manquant' });
        }
        if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is not configured');
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        
        // Vérifier le rôle
        // Fallback: vérifier dans la base de données
        const userResult = await db.query(
            'SELECT id, role, prenom, nom, email, telephone, ville, quartier, is_active FROM signal_moi.users WHERE id = $1',
            [decoded.id]
        );
        const user = (userResult.rows || [])[0];
        if (user && user.is_active !== false && lawRoles.includes(normalizeRole(user.role))) {
            req.user = user;
            return next();
        }
        
        return res.status(403).json({ error: 'Accès forces de l\'ordre requis' });
    } catch (err) {
        return res.status(401).json({ error: 'Token invalide', details: err.message });
    }
};

// Fonction utilitaire pour calculer le niveau d'urgence
const getUrgencyLevel = (type, description) => {
    const highRiskKeywords = ['violence', 'urgence', 'danger', 'alarm', 'appel'];
    const isHighRisk = highRiskKeywords.some(keyword => 
        type.toLowerCase().includes(keyword) || description.toLowerCase().includes(keyword)
    );
    return isHighRisk ? 'high' : 'medium';
};

// Tous les commissariats voient les nouveaux dossiers. Une fois pris en
// charge, un dossier devient visible uniquement au commissariat responsable.
const assignedCaseCondition = (signalementAlias = 's') => `(
  (${signalementAlias}.assigned_to IS NULL AND EXISTS (
    SELECT 1 FROM signal_moi.users current_user
    WHERE current_user.id = $1
      AND LOWER(REPLACE(REPLACE(current_user.role, '_', ' '), '-', ' ')) = ANY(ARRAY['commissariat', 'compte commissariat', 'police', 'policier', 'gendarmerie', 'force ordre'])
  ))
  OR ${signalementAlias}.assigned_to = $1
  OR ($2 <> '' AND EXISTS (
    SELECT 1 FROM signal_moi.users station
    WHERE station.id = ${signalementAlias}.assigned_to
      AND station.is_active = true
      AND LOWER(REPLACE(REPLACE(station.role, '_', ' '), '-', ' ')) IN ('commissariat', 'compte commissariat')
      AND LOWER(COALESCE(station.quartier, '')) = LOWER($2)
  ))
  OR ($2 <> '' AND EXISTS (
    SELECT 1
    FROM signal_moi.users reporter
    WHERE reporter.id = ${signalementAlias}.user_id
      AND LOWER(TRIM(COALESCE(reporter.quartier, ''))) = LOWER(TRIM($2))
  ))
)
`;

const assertAssignedCaseAccess = async (caseId, user) => {
  const result = await db.query(
    `SELECT s.id FROM signal_moi.signalements s WHERE s.id = $3 AND ${assignedCaseCondition('s')}`,
    [user.id, String(user.quartier || '').trim(), caseId]
  );
  return result.rows.length > 0;
};

const rowsToCounts = (rows, key) => rows.reduce((counts, row) => {
  counts[row[key] || 'non_renseigne'] = Number(row.count || 0);
  return counts;
}, {});

// Les rapports police ne contiennent que les dossiers accessibles a l'agent
// ou au commissariat connecte : aucune statistique globale n'est exposee.
const getPoliceStatistics = async (user) => {
  const params = [user.id, String(user.quartier || '').trim()];
  const condition = assignedCaseCondition('s');
  const [totalsResult, statusResult, typeResult, zoneResult, monthResult, recentResult] = await Promise.all([
    db.query(`SELECT COUNT(*) AS total,
        COUNT(*) FILTER (WHERE s.statut = 'nouveau') AS nouveaux,
        COUNT(*) FILTER (WHERE s.statut = 'en_cours') AS en_cours,
        COUNT(*) FILTER (WHERE s.statut IN ('intervention_terminee', 'traite')) AS traites,
        COUNT(*) FILTER (WHERE LOWER(COALESCE(s.type, '')) IN ('violence', 'danger', 'accident', 'vol')) AS urgences
      FROM signal_moi.signalements s WHERE ${condition}`, params),
    db.query(`SELECT COALESCE(s.statut, 'non_renseigne') AS statut, COUNT(*) AS count
      FROM signal_moi.signalements s WHERE ${condition} GROUP BY s.statut ORDER BY count DESC`, params),
    db.query(`SELECT COALESCE(s.type, 'non_renseigne') AS type, COUNT(*) AS count
      FROM signal_moi.signalements s WHERE ${condition} GROUP BY s.type ORDER BY count DESC`, params),
    db.query(`SELECT COALESCE(NULLIF(split_part(s.localisation, ',', 1), ''), 'Zone inconnue') AS zone, COUNT(*) AS count
      FROM signal_moi.signalements s WHERE ${condition} GROUP BY zone ORDER BY count DESC LIMIT 20`, params),
    db.query(`SELECT TO_CHAR(date_trunc('month', s.created_at), 'YYYY-MM') AS month, COUNT(*) AS count
      FROM signal_moi.signalements s WHERE ${condition} GROUP BY month ORDER BY month DESC LIMIT 12`, params),
    db.query(`SELECT s.titre, s.type, s.statut, s.localisation, s.created_at
      FROM signal_moi.signalements s WHERE ${condition} ORDER BY s.created_at DESC LIMIT 10`, params)
  ]);
  const totals = totalsResult.rows[0] || {};
  return {
    generatedAt: new Date().toISOString(),
    scope: 'police',
    totals: {
      signalements: Number(totals.total || 0), nouveaux: Number(totals.nouveaux || 0),
      enCours: Number(totals.en_cours || 0), traites: Number(totals.traites || 0),
      urgences: Number(totals.urgences || 0)
    },
    byStatus: rowsToCounts(statusResult.rows, 'statut'),
    byType: rowsToCounts(typeResult.rows, 'type'),
    byZone: rowsToCounts(zoneResult.rows, 'zone'),
    byMonth: monthResult.rows.reverse().map((row) => ({ month: row.month, count: Number(row.count || 0) })),
    usersByRole: {},
    recentSignalements: recentResult.rows.map((row) => ({
      titre: row.titre, type: row.type, statut: row.statut,
      localisation: row.localisation, createdAt: row.created_at
    }))
  };
};

// Le commissariat transmet sa position depuis son propre appareil. L'admin ne
// saisit donc jamais de coordonnées sensibles ou imprécises à sa place.
router.put('/station-location', authMiddleware, async (req, res) => {
  try {
    if (!isCommissariatRole(req.user.role)) {
      return res.status(403).json({ error: 'Seul le compte commissariat peut enregistrer sa position' });
    }

    const latitude = Number(req.body?.latitude);
    const longitude = Number(req.body?.longitude);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      return res.status(400).json({ error: 'Coordonnées GPS invalides' });
    }

    await db.query(
      `INSERT INTO signal_moi.police_station_locations (commissariat_id, latitude, longitude, updated_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (commissariat_id) DO UPDATE
       SET latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude, updated_at = NOW()`,
      [req.user.id, latitude, longitude]
    );

    res.json({ success: true });
  } catch (err) {
    if (err.code === '42P01') {
      return res.status(503).json({ error: 'La migration de géolocalisation doit être exécutée avant l’activation.' });
    }
    console.error('[LAW-ENFORCEMENT PUT /station-location] Erreur:', err);
    res.status(500).json({ error: 'Impossible d’enregistrer la position du commissariat' });
  }
});

// GET /api/law-enforcement/dashboard - Alertes urgentes
router.get('/dashboard', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;
    
    // Récupérer les signalements "violence" non traités
    const alertsResult = await db.query(`
      SELECT 
        s.id, s.titre, s.type, s.statut, s.created_at,
        u.prenom, u.nom, u.telephone, u.email
      FROM signal_moi.signalements s
      LEFT JOIN signal_moi.users u ON u.id = s.user_id
      WHERE COALESCE(LOWER(s.statut), 'nouveau') NOT IN ('fermé', 'ferme', 'closed', 'traite', 'intervention_terminee', 'fausse_alerte')
        AND ${assignedCaseCondition('s')}
      ORDER BY s.created_at DESC
      LIMIT 20
    `, [req.user.id, String(req.user.quartier || '').trim()]);

    const alerts = alertsResult.rows.map(s => ({
      id: s.id,
      titre: s.titre,
      type: s.type,
      statut: s.statut,
      urgency: getUrgencyLevel(s.type, s.titre),
      createdAt: s.created_at,
      reporter: { prenom: s.prenom, nom: s.nom, telephone: s.telephone, email: s.email }
    }));

    // Trier par urgence
    alerts.sort((a, b) => {
      if (a.urgency === 'high' && b.urgency !== 'high') return -1;
      if (a.urgency !== 'high' && b.urgency === 'high') return 1;
      return new Date(b.createdAt) - new Date(a.createdAt);
    });

    const dashboard = {
      officer: req.user,
      stats: {
        totalAlerts: alerts.length,
        highPriority: alerts.filter(a => a.urgency === 'high').length,
        inProgress: alerts.filter(a => a.statut === 'en_cours').length
      },
      alerts: alerts
    };

    console.log(`[LAW-ENFORCEMENT GET /dashboard] ${alerts.length} alertes pour ${userId}`);
    res.json(dashboard);
  } catch (err) {
    console.error('[LAW-ENFORCEMENT GET /dashboard] Erreur:', err);
    res.status(500).json({ error: 'Erreur serveur', details: err.message });
  }
});

// GET /api/law-enforcement/alerts - Liste des alertes avec tri par urgence
router.get('/alerts', authMiddleware, async (req, res) => {
  try {
    const result = await db.query(`
      SELECT 
        s.id, s.titre, s.description, s.type, s.statut,
        s.localisation, s.latitude, s.longitude, s.created_at,
        u.prenom, u.nom, u.telephone, u.email, u.id as user_id
      FROM signal_moi.signalements s
      LEFT JOIN signal_moi.users u ON u.id = s.user_id
      WHERE COALESCE(LOWER(s.statut), 'nouveau') NOT IN ('fermé', 'ferme')
        AND ${assignedCaseCondition('s')}
      ORDER BY s.created_at DESC
      LIMIT 100
    `, [req.user.id, String(req.user.quartier || '').trim()]);

    const alerts = result.rows.map(s => ({
      id: s.id,
      titre: s.titre,
      description: s.description,
      type: s.type,
      statut: s.statut,
      urgency: getUrgencyLevel(s.type, s.description),
      localisation: s.localisation,
      latitude: s.latitude === null ? null : Number(s.latitude),
      longitude: s.longitude === null ? null : Number(s.longitude),
      coordinates: { lat: s.latitude === null ? null : Number(s.latitude), lng: s.longitude === null ? null : Number(s.longitude) },
      createdAt: s.created_at,
      reporter: { id: s.user_id, prenom: s.prenom, nom: s.nom, telephone: s.telephone, email: s.email }
    }));

    // Trier par urgence
    alerts.sort((a, b) => {
      if (a.urgency === 'high' && b.urgency !== 'high') return -1;
      if (a.urgency !== 'high' && b.urgency === 'high') return 1;
      return new Date(b.createdAt) - new Date(a.createdAt);
    });

    console.log(`[LAW-ENFORCEMENT GET /alerts] ${alerts.length} alertes triées`);
    res.json(alerts);
  } catch (err) {
    console.error('[LAW-ENFORCEMENT GET /alerts] Erreur:', err);
    res.status(500).json({ error: 'Erreur serveur', details: err.message });
  }
});

// GET /api/law-enforcement/case/:id - Détails d'un signalement
// GET /api/law-enforcement/agents - Agents rattaches au commissariat connecte
router.get('/agents', authMiddleware, async (req, res) => {
  try {
    const role = normalizeRole(req.user.role);
    if (!isCommissariatRole(role)) {
      return res.status(403).json({ error: 'Seul le compte commissariat peut consulter la liste de ses agents.' });
    }
    const commissariatName = req.user.quartier || 'Commissariat central de Sedhiou';
    const params = [commissariatName];
    const where = "WHERE LOWER(COALESCE(role, '')) IN ('police', 'policier', 'gendarmerie', 'force_ordre') AND is_active = true AND LOWER(COALESCE(quartier, '')) = LOWER($1)";

    const result = await db.query(
      `SELECT id, prenom, nom, email, telephone, ville, quartier, role, is_active
       FROM signal_moi.users
       ${where}
       ORDER BY nom ASC, prenom ASC
       LIMIT 200`,
      params
    );

    res.json({ commissariat: commissariatName, agents: result.rows || [] });
  } catch (err) {
    console.error('[LAW-ENFORCEMENT GET /agents] Erreur:', err);
    res.status(500).json({ error: 'Erreur serveur', details: err.message });
  }
});

// GET /api/law-enforcement/statistics - statistiques limitees a la zone police
router.get('/statistics', authMiddleware, async (req, res) => {
  try {
    res.json(await getPoliceStatistics(req.user));
  } catch (err) {
    console.error('[LAW-ENFORCEMENT GET /statistics] Erreur:', err);
    res.status(500).json({ error: 'Erreur statistiques police' });
  }
});

// GET /api/law-enforcement/statistics/export?format=pdf|excel
router.get('/statistics/export', authMiddleware, async (req, res) => {
  try {
    const format = String(req.query.format || 'excel').toLowerCase();
    await sendStatisticsExport(res, await getPoliceStatistics(req.user), format === 'pdf' ? 'pdf' : 'excel');
  } catch (err) {
    console.error('[LAW-ENFORCEMENT GET /statistics/export] Erreur:', err);
    if (!res.headersSent) res.status(500).json({ error: 'Export statistiques police impossible' });
  }
});

// POST /api/law-enforcement/agents - Creation d'un agent par le compte commissariat
router.post('/agents', authMiddleware, async (req, res) => {
  try {
    const role = normalizeRole(req.user.role);
    if (role !== 'commissariat') {
      return res.status(403).json({ error: 'Seul un compte commissariat peut creer ses agents' });
    }

    const commissariatName = req.user.quartier || 'Commissariat central de Sedhiou';

    const agent = {
      prenom: String(req.body.prenom || '').trim(),
      nom: String(req.body.nom || '').trim(),
      email: String(req.body.email || '').trim().toLowerCase(),
      telephone: String(req.body.telephone || '').trim(),
      password: String(req.body.password || ''),
      ville: String(req.body.ville || req.user.ville || 'Sedhiou').trim() || 'Sedhiou',
      quartier: String(commissariatName).trim() || 'Commissariat central de Sedhiou',
      role: 'police'
    };

    if (!agent.prenom || !agent.nom || !agent.email || !agent.telephone || !agent.password) {
      return res.status(400).json({ error: 'Prenom, nom, email, telephone et mot de passe sont requis' });
    }
    const passwordCheck = validatePassword(agent.password);
    if (!passwordCheck.valid) return res.status(400).json({ error: passwordCheck.message });

    const duplicateRes = await db.query(
      `SELECT id, email, telephone
       FROM signal_moi.users
       WHERE LOWER(email) = LOWER($1)
          OR REPLACE(COALESCE(telephone, ''), ' ', '') = $2
       LIMIT 1`,
      [agent.email, agent.telephone.replace(/\s+/g, '')]
    );

    if (duplicateRes.rows.length > 0) {
      const existing = duplicateRes.rows[0];
      if (String(existing.email || '').toLowerCase() === agent.email) {
        return res.status(400).json({ error: 'Cet email est deja utilise' });
      }
      return res.status(400).json({ error: 'Ce numero de telephone est deja utilise' });
    }

    const hashed = await bcrypt.hash(agent.password, 12);
    const result = await db.query(
      `INSERT INTO signal_moi.users (id, prenom, nom, email, telephone, password, ville, quartier, role, is_active, email_verified)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, true, true)
       RETURNING id, prenom, nom, email, telephone, ville, quartier, role, is_active`,
      [uuidv4(), agent.prenom, agent.nom, agent.email, agent.telephone, hashed, agent.ville, agent.quartier, agent.role]
    );

    res.status(201).json({
      message: 'Agent cree et rattache au commissariat',
      commissariat: agent.quartier,
      agent: result.rows[0]
    });
  } catch (err) {
    console.error('[LAW-ENFORCEMENT POST /agents] Erreur:', err);
    res.status(500).json({ error: 'Erreur lors de la creation de l agent', details: err.message });
  }
});

router.get('/case/:id', authMiddleware, async (req, res) => {
  try {
    const caseId = req.params.id;
    if (!await assertAssignedCaseAccess(caseId, req.user)) {
      return res.status(403).json({ error: 'Accès à ce dossier refusé' });
    }
    
    const result = await db.query(`
      SELECT 
        s.id, s.titre, s.description, s.type, s.statut,
        s.localisation, s.latitude, s.longitude, s.created_at,
        u.id as user_id, u.prenom, u.nom, u.telephone, u.email
      FROM signal_moi.signalements s
      LEFT JOIN signal_moi.users u ON u.id = s.user_id
      WHERE s.id = $1
    `, [caseId]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Signalement non trouvé' });
    }

    const s = result.rows[0];
    const caseDetails = {
      id: s.id,
      titre: s.titre,
      description: s.description,
      type: s.type,
      statut: s.statut,
      urgency: getUrgencyLevel(s.type, s.description),
      localisation: s.localisation,
      coordinates: { lat: parseFloat(s.latitude || 0), lng: parseFloat(s.longitude || 0) },
      createdAt: s.created_at,
      reporter: { 
        id: s.user_id, 
        prenom: s.prenom, 
        nom: s.nom, 
        telephone: s.telephone, 
        email: s.email 
      },
      actions: {
        canRespond: ['nouveau', 'en_cours'].includes(s.statut),
        canUpdateStatus: true,
        canContact: true,
        canTransfer: isCommissariatRole(req.user.role)
      }
    };

    console.log(`[LAW-ENFORCEMENT GET /case/:id] Cas ${caseId}`);
    res.json(caseDetails);
  } catch (err) {
    console.error('[LAW-ENFORCEMENT GET /case/:id] Erreur:', err);
    res.status(500).json({ error: 'Erreur serveur', details: err.message });
  }
});

// POST /api/law-enforcement/case/:id/take-action - Prendre en charge un signalement
router.post('/case/:id/take-action', authMiddleware, async (req, res) => {
  try {
    const caseId = req.params.id;
    const userId = req.user.id;
    if (!await assertAssignedCaseAccess(caseId, req.user)) {
      return res.status(403).json({ error: 'Accès à ce dossier refusé' });
    }

    // Le dossier est revendique atomiquement par le premier commissariat qui
    // agit. Cela evite que deux postes interviennent sur le meme dossier.
    const stationResult = await db.query(
      `SELECT id FROM signal_moi.users
       WHERE LOWER(REPLACE(REPLACE(role, '_', ' '), '-', ' ')) IN ('commissariat', 'compte commissariat')
         AND LOWER(COALESCE(quartier, '')) = LOWER(COALESCE($1, ''))
         AND is_active = true
       LIMIT 1`,
      [String(req.user.quartier || '').trim()]
    );
    const responsibleStationId = isCommissariatRole(req.user.role)
      ? userId
      : (stationResult.rows[0]?.id || userId);

    const result = await db.query(
      `UPDATE signal_moi.signalements
       SET assigned_to = $1, statut = 'en_cours', updated_at = NOW()
       WHERE id = $2 AND assigned_to IS NULL
       RETURNING id, statut, assigned_to`,
      [responsibleStationId, caseId]
    );

    if (result.rows.length === 0) {
      return res.status(409).json({ error: 'Ce dossier a déjà été pris en charge par un autre commissariat' });
    }

    console.log(`[LAW-ENFORCEMENT POST /case/:id/take-action] ${userId} a pris en charge ${caseId}`);
    res.json({ success: true, statut: result.rows[0].statut });
  } catch (err) {
    console.error('[LAW-ENFORCEMENT POST /case/:id/take-action] Erreur:', err);
    res.status(500).json({ error: 'Erreur serveur', details: err.message });
  }
});

// PUT /api/law-enforcement/case/:id/status - Mettre à jour le statut
router.put('/case/:id/status', authMiddleware, async (req, res) => {
  try {
    const caseId = req.params.id;
    const { statut, notes } = req.body;
    if (!await assertAssignedCaseAccess(caseId, req.user)) {
      return res.status(403).json({ error: 'Accès à ce dossier refusé' });
    }

    const validStatus = ['nouveau', 'en_cours', 'sur_place', 'intervention_terminee', 'traite', 'fausse_alerte'];
    if (!validStatus.includes(statut)) {
      return res.status(400).json({ error: 'Statut invalide' });
    }

    const result = await db.query(
      'UPDATE signal_moi.signalements SET statut = $1, updated_at = NOW() WHERE id = $2 RETURNING id, statut',
      [statut, caseId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Signalement non trouvé' });
    }

    console.log(`[LAW-ENFORCEMENT PUT /case/:id/status] ${caseId} -> ${statut}`);

    // Notifier les followers du signalement (création d'entrées notifications + émission socket)
    try {
      const followers = await FollowedCase.followersByCase(caseId);
      if (followers && followers.length > 0) {
        const notifText = `Le statut du dossier ${caseId} a été mis à jour: ${statut}`;
        const insertPromises = followers.map(uid => db.query(
          `INSERT INTO signal_moi.notifications (id, user_id, type, titre, message, reference_id, est_lu, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())`,
          [require('uuid').v4(), uid, 'statut', 'Mise à jour dossier', notifText, caseId, false]
        ));
        await Promise.all(insertPromises);

        // Émettre via socket si disponible
        if (global.io) {
          followers.forEach(uid => {
            global.io.to(`user_${uid}`).emit('followed_case_update', {
              signalementId: caseId,
              nouveauStatut: statut,
              message: notifText,
              timestamp: new Date()
            });
          });
        }
      }
    } catch (nerr) {
      console.error('[LAW-ENFORCEMENT PUT /case/:id/status] Erreur notification followers:', nerr.message);
    }

    res.json({ success: true, statut: result.rows[0].statut });
  } catch (err) {
    console.error('[LAW-ENFORCEMENT PUT /case/:id/status] Erreur:', err);
    res.status(500).json({ error: 'Erreur serveur', details: err.message });
  }
});

// GET /api/law-enforcement/history - Historique des interventions
router.get('/history', authMiddleware, async (req, res) => {
  try {
    const result = await db.query(`
      SELECT 
        s.id, s.titre, s.type, s.statut, s.created_at, s.updated_at,
        u.prenom, u.nom
      FROM signal_moi.signalements s
      LEFT JOIN signal_moi.users u ON u.id = s.user_id
      WHERE s.statut IN ('intervention_terminee', 'traite', 'fausse_alerte', 'closed', 'ferme', 'fermé')
        AND ${assignedCaseCondition('s')}
      ORDER BY s.updated_at DESC
      LIMIT 50
    `, [req.user.id, String(req.user.quartier || '').trim()]);

    const history = result.rows.map(s => ({
      id: s.id,
      titre: s.titre,
      type: s.type,
      statut: s.statut,
      createdAt: s.created_at,
      completedAt: s.updated_at,
      reporter: { prenom: s.prenom, nom: s.nom }
    }));

    console.log(`[LAW-ENFORCEMENT GET /history] ${history.length} interventions`);
    res.json(history);
  } catch (err) {
    console.error('[LAW-ENFORCEMENT GET /history] Erreur:', err);
    res.status(500).json({ error: 'Erreur serveur', details: err.message });
  }
});

// POST /api/law-enforcement/case/:id/report - Ajouter un rapport/notes
router.post('/case/:id/report', authMiddleware, async (req, res) => {
  try {
    const caseId = req.params.id;
    const { notes, findings } = req.body;
    if (!await assertAssignedCaseAccess(caseId, req.user)) {
      return res.status(403).json({ error: 'Accès à ce dossier refusé' });
    }

    if (!notes) {
      return res.status(400).json({ error: 'Notes requises' });
    }

    // Pour l'instant, on retourne juste un succès
    // Dans une vraie app, il faudrait créer une table "reports"
    console.log(`[LAW-ENFORCEMENT POST /case/:id/report] Rapport ajouté pour ${caseId}`);
    res.json({ success: true, message: 'Rapport ajouté avec succès' });
  } catch (err) {
    console.error('[LAW-ENFORCEMENT POST /case/:id/report] Erreur:', err);
    res.status(500).json({ error: 'Erreur serveur', details: err.message });
  }
});

module.exports = router;
