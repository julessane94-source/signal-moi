// backend/src/routes/collaborator.routes.js
// Dashboard pour les collaborateurs (ONG, Association)

const express = require('express');
const router = express.Router();
const db = require('../config/database');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const FollowedCase = require('../models/FollowedCase');
const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');
const { getCompleteStatistics, sendStatisticsExport } = require('../utils/statisticsReport');

// Les images sont gardées en mémoire pendant la requête puis enregistrées
// dans PostgreSQL : aucun fichier temporaire ne dépend du disque éphémère Render.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowedExtensions = {
      'image/jpeg': ['.jpg', '.jpeg'],
      'image/png': ['.png'],
      'image/gif': ['.gif'],
      'image/webp': ['.webp']
    };
    const extension = path.extname(file.originalname || '').toLowerCase();
    if (allowedExtensions[file.mimetype]?.includes(extension)) {
      cb(null, true);
    } else {
      cb(new Error('Format d’image non pris en charge. Utilisez JPG, PNG, GIF ou WebP.'));
    }
  }
});

const uploadCampaignImage = (req, res, next) => {
  // Le frontend mobile transmet désormais l'image en Data URL JSON.
  // Le support multipart est conservé pour les anciennes versions du client.
  if (req.is('application/json') && req.body?.imageData) {
    try {
      const match = String(req.body.imageData).match(/^data:(image\/(?:jpeg|png|gif|webp));base64,([A-Za-z0-9+/=]+)$/);
      if (!match) return res.status(400).json({ error: 'Image invalide. Utilisez JPG, PNG, GIF ou WebP.' });
      const buffer = Buffer.from(match[2], 'base64');
      if (!buffer.length) return res.status(400).json({ error: 'Le fichier image est vide.' });
      if (buffer.length > 5 * 1024 * 1024) return res.status(413).json({ error: 'Image trop volumineuse : 5 Mo maximum.' });
      const mimeType = match[1];
      const extension = path.extname(String(req.body.imageName || '')).toLowerCase();
      const expectedExtensions = {
        'image/jpeg': ['.jpg', '.jpeg'],
        'image/png': ['.png'],
        'image/gif': ['.gif'],
        'image/webp': ['.webp']
      };
      if (!expectedExtensions[mimeType].includes(extension)) {
        return res.status(400).json({ error: 'L’extension du fichier ne correspond pas à son format.' });
      }
      req.file = {
        buffer,
        size: buffer.length,
        mimetype: mimeType,
        originalname: path.basename(String(req.body.imageName))
      };
      return next();
    } catch (err) {
      console.warn('[COLLABORATOR POST /campaigns] Image JSON invalide:', err.message);
      return res.status(400).json({ error: 'Impossible de traiter cette image.' });
    }
  }

  upload.single('image')(req, res, (err) => {
    if (!err) return next();
    const tooLarge = err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE';
    console.warn('[COLLABORATOR POST /campaigns] Upload refusé:', err.message);
    return res.status(tooLarge ? 413 : 400).json({
      error: tooLarge ? 'Image trop volumineuse : 5 Mo maximum.' : err.message
    });
  });
};

// Middleware d'authentification collaborateur
const authMiddleware = async (req, res, next) => {
    try {
        const token = req.headers.authorization?.replace('Bearer ', '');
        if (!token) {
            return res.status(401).json({ error: 'Token d\'authentification manquant' });
        }
        if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is not configured');
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        
        // Vérifier le rôle et l'état actif depuis la base à chaque requête.
        const userResult = await db.query(
            'SELECT id, role, is_active FROM signal_moi.users WHERE id = $1',
            [decoded.id]
        );
        const user = (userResult.rows || [])[0];
        const normalizedRole = String(user?.role || '').trim().toLowerCase();
        if (user && ['collaborateur', 'collaborator'].includes(normalizedRole) && user.is_active !== false) {
            req.user = { id: user.id, role: 'collaborateur' };
            return next();
        }
        
        return res.status(403).json({ error: 'Accès collaborateur requis' });
    } catch (err) {
        return res.status(401).json({ error: 'Token invalide', details: err.message });
    }
};

const getPendingNotificationCount = async (userId) => {
  const pendingNotificationQueries = [
    'SELECT COUNT(*) as count FROM signal_moi.notifications WHERE user_id = $1 AND est_lu = false',
    'SELECT COUNT(*) as count FROM signal_moi.notifications WHERE user_id = $1 AND is_read = false'
  ];

  for (const sql of pendingNotificationQueries) {
    try {
      return await db.query(sql, [userId]);
    } catch (err) {
      const errorCode = err.code || err.parent?.code;
      const errorMessage = err.message || '';
      if (errorCode === '42703' || errorMessage.includes('does not exist')) {
        continue;
      }
      throw err;
    }
  }

  return { rows: [{ count: '0' }] };
};

// GET /api/collaborator/dashboard - Vue d'ensemble du tableau de bord
router.get('/dashboard', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;
    
    // Récupérer les stats
    const [signalementCount, campaignCount, notificationCount] = await Promise.all([
      db.query(`
        SELECT COUNT(*) as count
        FROM signal_moi.signalements s
        WHERE EXISTS (
          SELECT 1 FROM signal_moi.collaborator_signalement_types cst
          WHERE cst.collaborator_id = $1 AND cst.type_code = s.type
        )
          AND COALESCE(s.statut, 'nouveau') NOT IN ('ferme', 'fermé', 'closed')
      `, [userId]),
      db.query('SELECT COUNT(*) as count FROM signal_moi.campagnes WHERE created_by = $1', [userId]),
      getPendingNotificationCount(userId)
    ]);

    const dashboard = {
      collaborator: req.user,
      stats: {
        totalSignalements: parseInt(signalementCount.rows[0].count),
        totalCampaigns: parseInt(campaignCount.rows[0].count),
        pendingNotifications: parseInt(notificationCount.rows[0].count)
      },
      recentActivity: {
        notifications: [],
        signalements: [],
        campaigns: []
      }
    };

    console.log(`[COLLABORATOR GET /dashboard] Collaborateur ${userId}`);
    res.json(dashboard);
  } catch (err) {
    console.error('[COLLABORATOR GET /dashboard] Erreur:', err);
    res.status(500).json({ error: 'Erreur serveur', details: err.message });
  }
});

// GET /api/collaborator/notifications - Notifications + Messages + Rappels
router.get('/notifications', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;
    
    const result = await db.query(`
      SELECT 
        'new_case' as type, 
        id as notification_id,
        'Nouveau cas signalé' as title,
        'Un signalement a été enregistré' as message,
        created_at,
        false as is_read
      FROM signal_moi.signalements s
      WHERE s.created_at > NOW() - INTERVAL '7 days'
        AND EXISTS (
          SELECT 1 FROM signal_moi.collaborator_signalement_types cst
          WHERE cst.collaborator_id = $1 AND cst.type_code = s.type
        )
      LIMIT 20
    `, [userId]);

    const notifications = result.rows.map(n => ({
      id: n.notification_id,
      type: n.type,
      title: n.title,
      message: n.message,
      timestamp: n.created_at,
      isRead: n.is_read
    }));

    console.log(`[COLLABORATOR GET /notifications] ${notifications.length} notifications`);
    res.json(notifications);
  } catch (err) {
    console.error('[COLLABORATOR GET /notifications] Erreur:', err);
    res.status(500).json({ error: 'Erreur serveur', details: err.message });
  }
});

// GET /api/collaborator/signalements - Signalements assignés
router.get('/signalements', authMiddleware, async (req, res) => {
  try {
    const result = await db.query(`
      SELECT 
        s.id, s.titre, s.description, s.type, s.statut, s.est_anonyme,
        s.localisation, s.latitude, s.longitude, s.verification_status, s.verification_note, s.verified_at,
        s.created_at, u.prenom, u.nom, u.email, u.telephone
      FROM signal_moi.signalements s
      LEFT JOIN signal_moi.users u ON u.id = s.user_id
      WHERE COALESCE(s.statut, 'nouveau') NOT IN ('ferme', 'fermé', 'closed')
        AND EXISTS (
          SELECT 1 FROM signal_moi.collaborator_signalement_types cst
          WHERE cst.collaborator_id = $1 AND cst.type_code = s.type
        )
      ORDER BY s.created_at DESC
      LIMIT 50
    `, [req.user.id]);

    const signalementIds = result.rows.map((row) => row.id);
    const filesBySignalement = {};
    if (signalementIds.length) {
      const files = await db.query(
        `SELECT id, signalement_id, nom_fichier, chemin, type, taille, mime_type, description, created_at
         FROM signal_moi.fichiers WHERE signalement_id = ANY($1::uuid[]) ORDER BY created_at DESC`,
        [signalementIds]
      );
      files.rows.forEach((file) => {
        if (!filesBySignalement[file.signalement_id]) filesBySignalement[file.signalement_id] = [];
        filesBySignalement[file.signalement_id].push({
          id: file.id, nom_fichier: file.nom_fichier, chemin: file.chemin,
          type: file.type, taille: file.taille, mime_type: file.mime_type,
          description: file.description, created_at: file.created_at,
          url: `/api/signalements/fichiers/${file.id}`
        });
      });
    }

    const signalements = result.rows.map(s => ({
      id: s.id,
      titre: s.titre,
      description: s.description,
      type: s.type,
      statut: s.statut,
      verificationStatus: s.verification_status || 'en_attente',
      verificationNote: s.verification_note || null,
      verifiedAt: s.verified_at || null,
      localisation: s.localisation,
      coordinates: { lat: s.latitude, lng: s.longitude },
      createdAt: s.created_at,
      fichiers: filesBySignalement[s.id] || [],
      author: s.est_anonyme ? null : { prenom: s.prenom, nom: s.nom, email: s.email, telephone: s.telephone }
    }));

    console.log(`[COLLABORATOR GET /signalements] ${signalements.length} signalements`);
    res.json(signalements);
  } catch (err) {
    console.error('[COLLABORATOR GET /signalements] Erreur:', err);
    res.status(500).json({ error: 'Erreur serveur', details: err.message });
  }
});

// GET /api/collaborator/campaigns - Campagnes
router.get('/campaigns', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;
    
    const result = await db.query(`
      SELECT 
        id, titre, description, type, date_debut, date_fin,
        lieu, est_actif, created_at
      FROM signal_moi.campagnes
      WHERE created_by = $1
      ORDER BY date_debut DESC
    `, [userId]);

    const campaigns = result.rows.map(c => ({
      id: c.id,
      titre: c.titre,
      description: c.description,
      type: c.type, // Atéliers, publications, Actions terrain
      dateDebut: c.date_debut,
      dateFin: c.date_fin,
      lieu: c.lieu,
      estActif: c.est_actif,
      createdAt: c.created_at
    }));

    console.log(`[COLLABORATOR GET /campaigns] ${campaigns.length} campagnes`);
    res.json(campaigns);
  } catch (err) {
    console.error('[COLLABORATOR GET /campaigns] Erreur:', err);
    res.status(500).json({ error: 'Erreur serveur', details: err.message });
  }
});

// POST /api/collaborator/campaigns - Créer une campagne
const allowedCampaignTypes = ['formation', 'activite', 'sensibilisation', 'marche', 'conference', 'autre'];

router.post('/campaigns', authMiddleware, uploadCampaignImage, async (req, res) => {
  const userId = req.user.id;
  const { titre, description, type, dateDebut, dateFin, lieu, capaciteMax } = req.body;

  if (!titre || !type || !dateDebut || !dateFin || !lieu) {
    return res.status(400).json({ error: 'Titre, type, dates et lieu sont requis' });
  }
  if (!allowedCampaignTypes.includes(type)) {
    return res.status(400).json({ error: 'Type de campagne invalide' });
  }

  const startDate = new Date(dateDebut);
  const endDate = new Date(dateFin);
  if (isNaN(startDate.getTime()) || isNaN(endDate.getTime()) || startDate > endDate) {
    return res.status(400).json({ error: 'Dates invalides ou incohérentes' });
  }
  if (req.file && (!Buffer.isBuffer(req.file.buffer) || req.file.buffer.length === 0)) {
    return res.status(400).json({ error: 'Le fichier image reçu est vide ou invalide.' });
  }

  try {
    const campaign = await db.withTransaction(async (tx) => {
      let imageUrl = null;
      let imageFilename = null;
      if (req.file) {
        const extension = path.extname(req.file.originalname || '').toLowerCase();
        imageFilename = `${Date.now()}-${uuidv4()}${extension}`;
        imageUrl = `/uploads/campagnes/${imageFilename}`;
      }

      const result = await tx.query(`
        INSERT INTO signal_moi.campagnes
          (titre, description, type, date_debut, date_fin, lieu, capacite_max, created_by, est_actif, image_url)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        RETURNING id, titre, type, image_url, created_at
      `, [titre, description || '', type, dateDebut, dateFin, lieu, capaciteMax || 100, userId, true, imageUrl]);

      const createdCampaign = result.rows[0];
      if (req.file) {
        const fileId = uuidv4();
        const chemin = `uploads/campagnes/${imageFilename}`;
        await tx.query(`
          INSERT INTO signal_moi.fichiers
            (id, campagne_id, nom_fichier, chemin, type, taille, mime_type, description, is_verified, uploaded_by, file_data, created_at, updated_at)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW(), NOW())
        `, [fileId, createdCampaign.id, req.file.originalname, chemin, 'image',
          req.file.size || req.file.buffer.length, req.file.mimetype, null, false, userId, req.file.buffer]);
      }
      return createdCampaign;
    });

    console.log(`[COLLABORATOR POST /campaigns] Campagne créée: ${campaign.id}; image: ${Boolean(req.file)}`);
    return res.status(201).json(campaign);
  } catch (err) {
    console.error('[COLLABORATOR POST /campaigns] Échec transactionnel:', err);
    return res.status(500).json({ error: 'La campagne n’a pas pu être enregistrée. Réessayez.' });
  }
});

// GET /api/collaborator/statistics - Statistiques completes
router.get('/statistics', authMiddleware, async (req, res) => {
  try {
    const stats = await getCompleteStatistics({ scope: 'collaborator', userId: req.user.id });
    console.log(`[COLLABORATOR GET /statistics] Stats completes retournees`);
    res.json(stats);
  } catch (err) {
    console.error('[COLLABORATOR GET /statistics] Erreur:', err);
    res.status(500).json({ error: 'Erreur serveur', details: err.message });
  }
});

// GET /api/collaborator/statistics/export?format=pdf|excel
router.get('/statistics/export', authMiddleware, async (req, res) => {
  try {
    const format = String(req.query.format || 'excel').toLowerCase();
    const stats = await getCompleteStatistics({ scope: 'collaborator', userId: req.user.id });
    await sendStatisticsExport(res, stats, format === 'pdf' ? 'pdf' : 'excel');
  } catch (err) {
    console.error('[COLLABORATOR GET /statistics/export] Erreur:', err);
    if (!res.headersSent) res.status(500).json({ error: 'Erreur export statistiques', details: err.message });
  }
});
// POST /api/collaborator/follow - suivre un signalement
router.post('/follow', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;
    const { caseId } = req.body;
    if (!caseId) return res.status(400).json({ error: 'caseId requis' });
    const scope = await db.query(
      `SELECT 1 FROM signal_moi.signalements s
       WHERE s.id = $1 AND EXISTS (
         SELECT 1 FROM signal_moi.collaborator_signalement_types cst
         WHERE cst.collaborator_id = $2 AND cst.type_code = s.type
       ) LIMIT 1`,
      [caseId, userId]
    );
    if (!scope.rows.length) {
      return res.status(403).json({ error: 'Ce dossier ne relève pas de vos catégories attribuées.' });
    }
    await FollowedCase.add(userId, caseId);
    res.json({ success: true });
  } catch (err) {
    console.error('[COLLABORATOR POST /follow] Erreur:', err);
    res.status(500).json({ error: 'Erreur serveur', details: err.message });
  }
});

// DELETE /api/collaborator/follow/:caseId - ne plus suivre
router.delete('/follow/:caseId', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;
    const { caseId } = req.params;
    await FollowedCase.remove(userId, caseId);
    res.json({ success: true });
  } catch (err) {
    console.error('[COLLABORATOR DELETE /follow/:caseId] Erreur:', err);
    res.status(500).json({ error: 'Erreur serveur', details: err.message });
  }
});

// GET /api/collaborator/followed - lister les dossiers suivis par le collaborateur
router.get('/followed', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;
    const rows = await FollowedCase.listByUser(userId);
    res.json(rows);
  } catch (err) {
    console.error('[COLLABORATOR GET /followed] Erreur:', err);
    res.status(500).json({ error: 'Erreur serveur', details: err.message });
  }
});

// GET /api/collaborator/export/cases?format=pdf|excel - exporter dossiers suivis
router.get('/export/cases', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;
    const format = (req.query.format || 'pdf').toLowerCase();
    console.log(`[EXPORT] Début export format=${format} userId=${userId}`);
    
    // Vérifier que les dépendances existent
    if (!ExcelJS) {
      console.error('[EXPORT] ❌ ExcelJS non chargé');
      return res.status(500).json({ error: 'ExcelJS non disponible' });
    }
    if (!PDFDocument) {
      console.error('[EXPORT] ❌ PDFDocument non chargé');
      return res.status(500).json({ error: 'PDFDocument non disponible' });
    }

    // Récupérer les dossiers suivis
    const cases = await FollowedCase.listByUser(userId);
    console.log(`[EXPORT] ${cases.length} dossiers trouvés pour l'utilisateur`);

    // Export Excel
    if (format === 'excel' || format === 'xlsx') {
      try {
        const workbook = new ExcelJS.Workbook();
        const sheet = workbook.addWorksheet('Dossiers suivis');
        sheet.columns = [
          { header: 'ID', key: 'id', width: 36 },
          { header: 'Titre', key: 'titre', width: 40 },
          { header: 'Statut', key: 'statut', width: 20 },
          { header: 'Créé le', key: 'created_at', width: 24 }
        ];
        
        // Ajouter les données
        cases.forEach(c => {
          sheet.addRow({
            id: c.id || 'N/A',
            titre: c.titre || 'Sans titre',
            statut: c.statut || 'N/A',
            created_at: c.created_at || new Date().toISOString()
          });
        });

        // Configurer les headers de réponse
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', 'attachment; filename="dossiers_suivis.xlsx"');
        
        // Écrire le fichier
        await workbook.xlsx.write(res);
        console.log(`[EXPORT] ✅ Export Excel réussi`);
        return;
      } catch (excelErr) {
        console.error('[EXPORT] ❌ Erreur Excel:', excelErr.message);
        return res.status(500).json({ error: 'Erreur lors de l\'export Excel', details: excelErr.message });
      }
    }

    // Export PDF (par défaut)
    try {
      const doc = new PDFDocument({ margin: 30, size: 'A4' });
      
      // Configurer les headers de réponse
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'attachment; filename="dossiers_suivis.pdf"');
      
      // Pipe le document vers la réponse
      doc.pipe(res);
      
      // Ajouter le contenu
      doc.fontSize(18).text('Dossiers suivis', { align: 'center' });
      doc.moveDown();
      
      if (cases.length === 0) {
        doc.fontSize(12).text('Aucun dossier suivi');
      } else {
        cases.forEach((c, idx) => {
          doc.fontSize(12).text(`${idx + 1}. ${c.titre || 'Sans titre'} (${c.id})`);
          doc.fontSize(10).text(`Statut: ${c.statut || 'N/A'}  •  Créé: ${c.created_at || 'N/A'}`);
          doc.moveDown();
        });
      }
      
      // Finaliser le document
      doc.on('finish', () => {
        console.log(`[EXPORT] ✅ Export PDF réussi`);
      });
      doc.on('error', (err) => {
        console.error('[EXPORT] ❌ Erreur PDF:', err.message);
      });
      doc.end();
    } catch (pdfErr) {
      console.error('[EXPORT] ❌ Erreur PDF:', pdfErr.message);
      return res.status(500).json({ error: 'Erreur lors de l\'export PDF', details: pdfErr.message });
    }
  } catch (err) {
    console.error('[EXPORT] ❌ Erreur générale:', err.message);
    res.status(500).json({ error: 'Erreur serveur', details: err.message });
  }
});

module.exports = router;

