const express = require('express');
const crypto = require('node:crypto');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const router = express.Router();
const db = require('../config/database');
const { protect } = require('../middleware/auth.middleware');
const SiteConfig = require('../models/SiteConfig');
const { persistHomePageImages } = require('../utils/imageStorage');
const { sendSimpleEmail, isSmtpConfigured } = require('../services/email.service');
const { validatePassword } = require('../utils/passwordPolicy');

const normalizeLogoUrl = (value) => {
  if (!value || typeof value !== 'string') return '/icons/icon-192x192.png';
  if (value.startsWith('data:')) return value;

  if (/^https?:\/\//i.test(value)) {
    try {
      const parsed = new URL(value);
      return parsed.pathname || '/icons/icon-192x192.png';
    } catch (err) {
      return '/icons/icon-192x192.png';
    }
  }

  return value;
};

const publicConfigCache = 'public, max-age=60, stale-while-revalidate=300';
const buildLogoUrl = (logoRecord) => {
  if (!logoRecord?.logo_data) return null;
  const version = logoRecord.updated_at ? new Date(logoRecord.updated_at).getTime() : Date.now();
  return `/uploads/logo?v=${version}`;
};

const cleanEmail = (value) => String(value || '').trim().toLowerCase();

let googleSigningKeysCache = { keys: [], expiresAt: 0 };



const getGoogleSigningKeys = async (forceRefresh = false) => {
  if (!forceRefresh && googleSigningKeysCache.expiresAt > Date.now()) return googleSigningKeysCache.keys;

  let response;
  try {
    response = await fetch('https://www.googleapis.com/oauth2/v3/certs', {
      signal: AbortSignal.timeout(8000)
    });
  } catch (error) {
    const unavailable = new Error('Google signing keys are unavailable');
    unavailable.code = 'GOOGLE_KEYS_UNAVAILABLE';
    throw unavailable;
  }
  if (!response.ok) {
    const unavailable = new Error('Google signing keys are unavailable');
    unavailable.code = 'GOOGLE_KEYS_UNAVAILABLE';
    throw unavailable;
  }

  const body = await response.json();
  const maxAgeValue = response.headers.get('cache-control')?.split('max-age=')[1]?.split(',')[0];
  const maxAge = Number(maxAgeValue || 300);
  googleSigningKeysCache = {
    keys: Array.isArray(body.keys) ? body.keys : [],
    expiresAt: Date.now() + Math.min(Math.max(maxAge, 60), 3600) * 1000
  };
  return googleSigningKeysCache.keys;
};

const verifyGoogleIdToken = async (idToken, allowedAudiences) => {
  const segments = String(idToken || '').split('.');
  if (segments.length !== 3) throw new Error('Malformed Google token');

  const encodedHeader = segments[0];
  const encodedPayload = segments[1];
  const encodedSignature = segments[2];
  const header = JSON.parse(Buffer.from(encodedHeader, 'base64url').toString('utf8'));
  const claims = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
  if (header.alg !== 'RS256' || !header.kid) throw new Error('Unsupported Google signature');

  let key = (await getGoogleSigningKeys()).find((candidate) => candidate.kid === header.kid);
  if (!key) key = (await getGoogleSigningKeys(true)).find((candidate) => candidate.kid === header.kid);
  if (!key || key.kty !== 'RSA') throw new Error('Google signing key not found');

  const crypto = require('crypto');
  const publicKey = crypto.createPublicKey({ key, format: 'jwk' });
  const validSignature = crypto.verify(
    'RSA-SHA256',
    Buffer.from(encodedHeader + '.' + encodedPayload),
    publicKey,
    Buffer.from(encodedSignature, 'base64url')
  );
  if (!validSignature) throw new Error('Invalid Google signature');

  const now = Math.floor(Date.now() / 1000);
  const validIssuer = ['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss);
  const validAudience = typeof claims.aud === 'string'
    ? allowedAudiences.includes(claims.aud)
    : Array.isArray(claims.aud) && claims.aud.some((audience) => allowedAudiences.includes(audience));
  const validAuthorizedParty = !claims.azp || allowedAudiences.includes(claims.azp);
  if (!validIssuer || !claims.sub || !validAudience || !validAuthorizedParty
      || !Number.isFinite(Number(claims.exp)) || Number(claims.exp) <= now
      || !Number.isFinite(Number(claims.iat)) || Number(claims.iat) > now + 60) {
    throw new Error('Invalid or expired Google claims');
  }
  return claims;
};

const cleanPhone = (value) => String(value || '').trim().replace(/\s+/g, '');

const getUnreadNotificationCount = async (userId) => {
  const queries = [
    `SELECT COUNT(*)::int as unread_count
     FROM signal_moi.notifications
     WHERE user_id = $1 AND est_lu = false`,
    `SELECT COUNT(*)::int as unread_count
     FROM signal_moi.notifications
     WHERE user_id = $1 AND is_read = false`
  ];

  for (const sql of queries) {
    try {
      const result = await db.query(sql, [userId]);
      return Number(result.rows?.[0]?.unread_count || 0);
    } catch (error) {
      const code = error.code || error.parent?.code;
      const message = error.message || '';
      if (code === '42703' || code === '42P01' || message.includes('does not exist')) {
        continue;
      }
      throw error;
    }
  }

  return 0;
};

// GET /api/auth/site-config - Récupère la configuration du site (PUBLIC - sans auth)
router.get('/site-config', async (req, res) => {
  try {
    const config = await SiteConfig.getAll();
    if (config.home_page && typeof config.home_page === 'object') {
      const persisted = await persistHomePageImages(config.home_page);
      if (persisted.changed) {
        config.home_page = persisted.homePage;
        await SiteConfig.set('home_page', JSON.stringify(persisted.homePage));
      }
    }
    
    // Récupérer le logo en base64 s'il existe
    let logoUrl = normalizeLogoUrl(config.logoUrl || config.logo_url || '/icons/icon-192x192.png');
    const logoRecord = await SiteConfig.getLogoBinary();
    logoUrl = buildLogoUrl(logoRecord) || logoUrl;
    
    // Coerce certains champs pour éviter les erreurs côté client
    const safeConfig = {
      ...config,
      logoUrl: logoUrl,
      contactEmail: config.contactEmail != null ? String(config.contactEmail) : '',
      contactPhone: config.contactPhone != null ? String(config.contactPhone) : '',
      address: config.address != null ? String(config.address) : '',
      socialLinks: typeof config.socialLinks === 'object' && config.socialLinks !== null
        ? {
            facebook: config.socialLinks.facebook != null ? String(config.socialLinks.facebook) : '',
            twitter: config.socialLinks.twitter != null ? String(config.socialLinks.twitter) : '',
            instagram: config.socialLinks.instagram != null ? String(config.socialLinks.instagram) : '',
            whatsapp: config.socialLinks.whatsapp != null ? String(config.socialLinks.whatsapp) : ''
          }
        : {}
    };
    // Récupérer quelques campagnes des collaborateurs à afficher sur l'accueil
    try {
      const campagnesRes = await db.query(`
        SELECT c.id, c.titre, c.description, c.type, c.date_debut, c.date_fin, c.lieu, c.image_url,
               u.id AS creator_id, u.prenom, u.nom, u.role
        FROM signal_moi.campagnes c
        LEFT JOIN signal_moi.users u ON u.id = c.created_by
        WHERE c.est_actif = true AND u.role = 'collaborateur'
        ORDER BY c.date_debut DESC
        LIMIT 6
      `);
      const collaboratorCampaigns = (campagnesRes.rows || []).map(c => ({
        id: c.id,
        titre: c.titre,
        description: c.description,
        type: c.type,
        date_debut: c.date_debut,
        date_fin: c.date_fin,
        lieu: c.lieu,
        image_url: c.image_url,
        creator: { id: c.creator_id, prenom: c.prenom, nom: c.nom, role: c.role }
      }));
      // Ensure clients don't serve a stale cached copy for site-config
      res.set('Cache-Control', publicConfigCache);
      res.json({ ...safeConfig, collaboratorCampaigns });
    } catch (err) {
      console.error('[GET /site-config] Erreur campagnes:', err);
      res.set('Cache-Control', publicConfigCache);
      res.json(safeConfig);
    }
  } catch (err) {
    console.error('[GET /site-config] Erreur:', err);
    // Retourner une configuration par défaut pour le dev local au lieu d'une 500
    const defaultConfig = {
      siteName: 'Signal-Moi (local)',
      logoUrl: '/icons/icon-192x192.png',
      theme: 'default',
      collaboratorCampaigns: []
    };
    res.set('Cache-Control', publicConfigCache);
    res.json(defaultConfig);
  }
});

// GET /api/auth/notifications/count - compteur non lu pour tous les espaces connectes
router.get('/notifications/count', protect, async (req, res) => {
  try {
    const unreadCount = await getUnreadNotificationCount(req.user.id);
    res.json({ success: true, unreadCount });
  } catch (error) {
    console.error('[AUTH NOTIFICATIONS COUNT] Erreur:', error.message);
    res.status(500).json({ success: false, message: 'Erreur serveur' });
  }
});

// PATCH /api/auth/notifications/read-all - marque les notifications de l'utilisateur comme lues
router.patch('/notifications/read-all', protect, async (req, res) => {
  const queries = [
    `UPDATE signal_moi.notifications
     SET est_lu = true
     WHERE user_id = $1 AND est_lu = false`,
    `UPDATE signal_moi.notifications
     SET is_read = true
     WHERE user_id = $1 AND is_read = false`
  ];

  try {
    for (const sql of queries) {
      try {
        await db.query(sql, [req.user.id]);
        return res.json({ success: true });
      } catch (error) {
        const code = error.code || error.parent?.code;
        const message = error.message || '';
        if (code === '42703' || code === '42P01' || message.includes('does not exist')) {
          continue;
        }
        throw error;
      }
    }

    res.json({ success: true });
  } catch (error) {
    console.error('[AUTH NOTIFICATIONS READ ALL] Erreur:', error.message);
    res.status(500).json({ success: false, message: 'Erreur serveur' });
  }
});

// GET /api/pages/users - Récupère la liste des utilisateurs par rôle (PUBLIC - pour About page)
router.get('/pages/users', async (req, res) => {
  try {
    const role = req.query.role || 'collaborateur';
    const allowedRoles = ['collaborateur', 'police'];
    
    if (!allowedRoles.includes(role)) {
      return res.status(400).json({ success: false, message: 'Role invalide' });
    }
    
    const result = await db.query(
      'SELECT id, prenom, nom, ville, quartier, role, is_active FROM signal_moi.users WHERE role = $1 AND is_active = true ORDER BY created_at DESC',
      [role]
    );
    
    res.json(result.rows);
  } catch (err) {
    console.error('[GET /pages/users] Erreur:', err);
    res.json([]);
  }
});

// Inscription
router.post('/register', async (req, res) => {
  const CURRENT_TERMS_VERSION = '2026-12-10';
  let newUserId = null;
  let tokenHash = null;
  try {
    if (req.body?.acceptTerms !== true || req.body?.acceptedTermsVersion !== CURRENT_TERMS_VERSION) {
      return res.status(400).json({ success: false, message: 'Vous devez consulter et accepter la version en vigueur des Conditions générales et de la Politique de confidentialité avant de créer votre compte.' });
    }

    const prenom = req.body.firstName || req.body.first_name || req.body.prenom;
    const nom = req.body.lastName || req.body.last_name || req.body.nom;
    const email = cleanEmail(req.body.email);
    const password = req.body.password;
    const telephone = cleanPhone(req.body.phone || req.body.telephone);
    const ville = req.body.city || req.body.ville;
    const quartier = req.body.quartier || req.body.district || 'Inconnu';
    const dataNaissance = req.body.dateNaissance || req.body.date_naissance || req.body.dob || '2000-01-01';
    const lieuNaissance = req.body.lieuNaissance || req.body.lieu_naissance || ville || 'Inconnu';

    if (!prenom || !nom || !email || !password || !telephone || !ville) {
      return res.status(400).json({
        success: false,
        message: 'Tous les champs sont obligatoires',
        required: ['prenom', 'nom', 'email', 'password', 'telephone', 'ville']
      });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ success: false, message: 'Email invalide' });
    }
    const passwordCheck = validatePassword(password);
    if (!passwordCheck.valid) {
      return res.status(400).json({ success: false, message: passwordCheck.message });
    }

    const existingResult = await db.query(
      `SELECT id, email, telephone, password, email_verified
       FROM signal_moi.users
       WHERE LOWER(email) = LOWER($1)
          OR REPLACE(COALESCE(telephone, ''), ' ', '') = $2
       LIMIT 1`,
      [email, telephone]
    );
    const existingUser = existingResult.rows?.[0];
    if (existingUser) {
      const sameEmail = cleanEmail(existingUser.email) === email;
      if (!sameEmail) {
        return res.status(409).json({
          success: false,
          code: 'PHONE_ALREADY_USED',
          message: 'Ce numéro de téléphone est déjà associé à un compte. Connectez-vous ou contactez le support si ce compte ne vous appartient pas.'
        });
      }
      const existingPasswordValid = await bcrypt.compare(password, existingUser.password || '');
      if (!existingPasswordValid) {
        return res.status(401).json({
          success: false,
          code: 'EXISTING_ACCOUNT_AUTHENTICATION_REQUIRED',
          message: 'Un compte existe déjà avec cette adresse. Vérifiez votre mot de passe ou utilisez « Mot de passe oublié ».'
        });
      }
      if (existingUser.email_verified === true) {
        return res.status(409).json({
          success: false,
          code: 'ACCOUNT_ALREADY_EXISTS',
          message: 'Un compte existe déjà avec cette adresse e-mail. Connectez-vous ou utilisez « Mot de passe oublié ».'
        });
      }
      if (!isSmtpConfigured) {
        return res.status(503).json({
          success: false,
          code: 'EMAIL_VERIFICATION_UNAVAILABLE',
          message: 'Votre compte existe déjà mais attend la vérification de votre adresse. Le service e-mail est momentanément indisponible.'
        });
      }

      await db.query(`
        CREATE TABLE IF NOT EXISTS signal_moi.email_verification_tokens (
          id BIGSERIAL PRIMARY KEY,
          user_id UUID NOT NULL,
          token_hash TEXT NOT NULL UNIQUE,
          expires_at TIMESTAMPTZ NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);
      await db.query('DELETE FROM signal_moi.email_verification_tokens WHERE user_id = $1', [existingUser.id]);
      const verificationToken = crypto.randomBytes(32).toString('hex');
      tokenHash = crypto.createHash('sha256').update(verificationToken).digest('hex');
      await db.query(
        "INSERT INTO signal_moi.email_verification_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, NOW() + INTERVAL '24 hours')",
        [existingUser.id, tokenHash]
      );
      const frontendUrl = String(process.env.FRONTEND_URL || 'https://signal-moi.sn').replace(/\/$/, '');
      const verificationUrl = frontendUrl + '/verify-email?token=' + encodeURIComponent(verificationToken);
      try {
        await sendSimpleEmail({
          to: email,
          subject: 'Vérifiez votre adresse e-mail – Signal-Moi',
          html: '<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#172b24"><h2>Votre compte Signal-Moi attend une vérification</h2><p>Confirmez votre adresse e-mail pour activer votre compte.</p><p><a href="' + verificationUrl + '" style="display:inline-block;padding:13px 20px;background:#087b55;color:white;border-radius:10px;text-decoration:none">Vérifier mon adresse e-mail</a></p><p>Ce lien expire dans 24 heures.</p></div>'
        });
      } catch (mailError) {
        console.error('[AUTH REGISTER] Renvoi de vérification impossible:', mailError.message);
        return res.status(502).json({
          success: false,
          code: 'VERIFICATION_EMAIL_FAILED',
          message: 'Votre compte existe déjà, mais le message de vérification n’a pas pu être envoyé. Réessayez dans quelques instants.'
        });
      }
      return res.status(200).json({
        success: true,
        verificationRequired: true,
        message: 'Votre compte existe déjà. Un nouveau lien de vérification vient d’être envoyé.'
      });
    }

    if (!isSmtpConfigured) {
      return res.status(503).json({
        success: false,
        code: 'EMAIL_VERIFICATION_UNAVAILABLE',
        message: 'La vérification par e-mail n’est pas encore configurée. Réessayez ultérieurement.'
      });
    }

    await db.query(`
      CREATE TABLE IF NOT EXISTS signal_moi.email_verification_tokens (
        id BIGSERIAL PRIMARY KEY,
        user_id UUID NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        expires_at TIMESTAMPTZ NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    const hashedPassword = await bcrypt.hash(password, 12);
    const insertResult = await db.query(
      'INSERT INTO signal_moi.users (prenom, nom, email, password, telephone, ville, quartier, date_naissance, lieu_naissance, role, email_verified, terms_accepted_version, terms_accepted_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, false, $11, NOW()) RETURNING id',
      [prenom, nom, email, hashedPassword, telephone, ville, quartier, dataNaissance, lieuNaissance, 'citoyen', CURRENT_TERMS_VERSION]
    );
    newUserId = insertResult.rows?.[0]?.id;
    if (!newUserId) throw new Error('Le compte utilisateur n’a pas été créé correctement.');

    const verificationToken = crypto.randomBytes(32).toString('hex');
    tokenHash = crypto.createHash('sha256').update(verificationToken).digest('hex');
    try {
      await db.query(
        "INSERT INTO signal_moi.email_verification_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, NOW() + INTERVAL '24 hours')",
        [newUserId, tokenHash]
      );
    } catch (tokenError) {
      // Éviter un compte orphelin si la création du jeton échoue.
      await db.query('DELETE FROM signal_moi.users WHERE id = $1 AND email_verified = false', [newUserId]).catch(() => {});
      newUserId = null;
      throw tokenError;
    }

    const frontendUrl = String(process.env.FRONTEND_URL || 'https://signal-moi.sn').replace(/\/$/, '');
    const verificationUrl = frontendUrl + '/verify-email?token=' + encodeURIComponent(verificationToken);
    try {
      await sendSimpleEmail({
        to: email,
        subject: 'Vérifiez votre adresse e-mail – Signal-Moi',
        html: '<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#172b24"><h2>Bienvenue sur Signal-Moi</h2><p>Confirmez que cette adresse e-mail vous appartient pour activer votre compte.</p><p><a href="' + verificationUrl + '" style="display:inline-block;padding:13px 20px;background:#087b55;color:white;border-radius:10px;text-decoration:none">Vérifier mon adresse e-mail</a></p><p>Ce lien expire dans 24 heures.</p></div>'
      });
    } catch (mailError) {
      // Le compte et son jeton sont conservés : le formulaire pourra relancer
      // l'envoi en reconnaissant le compte non vérifié au prochain essai.
      console.error('[AUTH REGISTER] E-mail de vérification non envoyé:', mailError.message);
      return res.status(502).json({
        success: false,
        code: 'VERIFICATION_EMAIL_FAILED',
        verificationRequired: true,
        message: 'Votre compte a été créé, mais le courriel de vérification n’a pas pu être envoyé. Réessayez l’inscription avec la même adresse pour recevoir un nouveau lien.'
      });
    }

    return res.status(201).json({
      success: true,
      verificationRequired: true,
      message: 'Un lien de vérification vient d’être envoyé à votre adresse e-mail.'
    });
  } catch (error) {
    console.error('[AUTH REGISTER] Erreur:', error.message);
    if (error.code === '23505' || error.message.includes('duplicate key') || error.message.includes('UNIQUE constraint')) {
      return res.status(409).json({
        success: false,
        code: 'ACCOUNT_ALREADY_EXISTS',
        message: 'Un compte utilise déjà cette adresse e-mail ou ce numéro de téléphone. Connectez-vous ou utilisez la récupération du mot de passe.'
      });
    }
    if (error.message.includes('does not exist')) {
      return res.status(500).json({
        success: false,
        code: 'REGISTRATION_SCHEMA_ERROR',
        message: 'Le service d’inscription nécessite une mise à jour de la base de données.'
      });
    }
    return res.status(500).json({
      success: false,
      code: 'REGISTRATION_FAILED',
      message: 'L’inscription n’a pas pu aboutir. Réessayez dans quelques instants.'
    });
  }
});

// Renvoyer le lien de vérification sans révéler si une adresse est inscrite.

router.post('/resend-verification', async (req, res) => {
  try {
    const email = cleanEmail(req.body?.email);
    if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) {
      return res.status(400).json({ success: false, message: 'Adresse e-mail invalide.' });
    }
    if (!isSmtpConfigured) return res.status(503).json({ success: false, message: 'Le service e-mail est momentanément indisponible.' });
    const result = await db.query('SELECT id, prenom, nom, email_verified FROM signal_moi.users WHERE LOWER(email) = LOWER($1) LIMIT 1', [email]);
    const user = result.rows?.[0];
    if (user && user.email_verified !== true) {
      await db.query(`CREATE TABLE IF NOT EXISTS signal_moi.email_verification_tokens (
        id BIGSERIAL PRIMARY KEY, user_id UUID NOT NULL, token_hash TEXT NOT NULL UNIQUE,
        expires_at TIMESTAMPTZ NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )`);
      await db.query('DELETE FROM signal_moi.email_verification_tokens WHERE user_id = $1', [user.id]);
      const token = crypto.randomBytes(32).toString('hex');
      const hash = crypto.createHash('sha256').update(token).digest('hex');
      await db.query('INSERT INTO signal_moi.email_verification_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, NOW() + INTERVAL \'24 hours\')', [user.id, hash]);
      const base = String(process.env.FRONTEND_URL || 'https://signal-moi.sn').replace(/\/$/, '');
      const url = base + '/verify-email?token=' + encodeURIComponent(token);
      try {
        await sendSimpleEmail({ to: email, subject: 'Votre lien de vérification Signal-Moi', html: '<p>Bonjour ' + String(user.prenom || '') + ',</p><p><a href="' + url + '">Vérifier mon adresse e-mail</a></p><p>Ce lien expire dans 24 heures.</p>' });
      } catch (mailError) {
        await db.query('DELETE FROM signal_moi.email_verification_tokens WHERE user_id = $1', [user.id]).catch(() => {});
        throw mailError;
      }
    }
    return res.json({ success: true, message: 'Si ce compte attend une vérification, un nouveau lien vient d’être envoyé.' });
  } catch (error) {
    console.error('[AUTH RESEND VERIFICATION] Erreur:', error.message);
    return res.status(500).json({ success: false, message: 'Impossible d’envoyer un nouveau lien pour le moment.' });
  }
});

// Vérification de l’adresse e-mail à partir du lien envoyé après inscription.
router.get('/verify-email', async (req, res) => {
  try {
    const rawToken = String(req.query.token || '').trim();
    if (!rawToken || rawToken.length > 256) return res.status(400).json({ success: false, message: 'Lien de vérification invalide.' });
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const found = await db.query(
      'SELECT id, user_id FROM signal_moi.email_verification_tokens WHERE token_hash = $1 AND expires_at > NOW() LIMIT 1',
      [tokenHash]
    );
    const record = found.rows?.[0];
    if (!record) return res.status(400).json({ success: false, message: 'Ce lien est invalide ou a expiré. Recommencez l’inscription ou contactez le support.' });
    await db.query('UPDATE signal_moi.users SET email_verified = true WHERE id = $1', [record.user_id]);
    await db.query('DELETE FROM signal_moi.email_verification_tokens WHERE user_id = $1', [record.user_id]);
    return res.json({ success: true, message: 'Adresse e-mail vérifiée. Vous pouvez maintenant vous connecter.' });
  } catch (error) {
    console.error('[AUTH VERIFY EMAIL] Erreur:', error.message);
    return res.status(500).json({ success: false, message: 'Impossible de vérifier cette adresse pour le moment.' });
  }
});

// Connexion
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ 
        success: false, 
        message: 'Email et mot de passe obligatoires'
      });
    }

    const result = await db.query('SELECT * FROM signal_moi.users WHERE email = $1', [email]);
    const users = result.rows || [];
    if (users.length === 0) {
      return res.status(401).json({ success: false, message: 'Email ou mot de passe incorrect' });
    }

    const user = users[0];
    if (user.email_verified === false) {
      // Ne bloquer que les comptes explicitement en attente d'un lien créé par ce flux.
      // Les anciens comptes, créés avant l'activation de la vérification, restent accessibles.
      let pendingVerification = { rows: [] };
      try {
        pendingVerification = await db.query(
          'SELECT id FROM signal_moi.email_verification_tokens WHERE user_id = $1 LIMIT 1',
          [user.id]
        );
      } catch (verificationTableError) {
        const code = verificationTableError.code || verificationTableError.parent?.code;
        if (code !== '42P01' && !String(verificationTableError.message || '').includes('does not exist')) {
          throw verificationTableError;
        }
      }
      if (pendingVerification.rows.length > 0) {
        return res.status(403).json({ success: false, message: 'Veuillez vérifier votre adresse e-mail avant de vous connecter.' });
      }
    }
    if (user.is_active === false) {
      return res.status(401).json({ success: false, message: 'Ce compte est desactive' });
    }
    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      return res.status(401).json({ success: false, message: 'Email ou mot de passe incorrect' });
    }

    const token = jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '7d' });
    res.json({
      success: true,
      token,
      user: {
        id: user.id,
        prenom: user.prenom,
        nom: user.nom,
        email: user.email,
        telephone: user.telephone,
        ville: user.ville,
        quartier: user.quartier,
        role: user.role
      }
    });
  } catch (error) {
    console.error('[AUTH LOGIN] Erreur:', error.message);
    res.status(500).json({ 
      success: false, 
      message: 'Erreur serveur',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// Récupérer les infos de l'utilisateur connecté
router.get('/me', protect, async (req, res) => {
  try {
    const result = await db.query('SELECT id, prenom, nom, email, telephone, ville, quartier, role, is_active FROM signal_moi.users WHERE id = $1', [req.user.id]);
    const users = result.rows || [];
    if (users.length === 0) {
      return res.status(404).json({ success: false, message: 'Utilisateur non trouvé' });
    }

    res.json({
      success: true,
      user: users[0]
    });
  } catch (error) {
    console.error('[AUTH ME] Erreur:', error.message);
    res.status(500).json({ 
      success: false, 
      message: 'Erreur serveur',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// GET /api/auth/profile - alias pour /me
router.get('/profile', protect, async (req, res) => {
  try {
    const result = await db.query('SELECT id, prenom, nom, email, telephone, ville, quartier, role, is_active FROM signal_moi.users WHERE id = $1', [req.user.id]);
    const users = result.rows || [];
    if (users.length === 0) return res.status(404).json({ success: false, message: 'Utilisateur non trouvé' });
    const user = users[0];
    res.json({ success: true, user });
  } catch (error) {
    console.error('[AUTH PROFILE] Erreur:', error.message);
    res.status(500).json({ success: false, message: 'Erreur serveur' });
  }
});

// PUT /api/auth/profile - mettre à jour le profil utilisateur connecté
router.put('/profile', protect, async (req, res) => {
  try {
    const { prenom, nom, telephone, ville, quartier } = req.body;
    const fields = [];
    const values = [];
    let idx = 1;
    if (prenom !== undefined) { fields.push(`prenom = $${idx++}`); values.push(prenom) }
    if (nom !== undefined) { fields.push(`nom = $${idx++}`); values.push(nom) }
    if (telephone !== undefined) { fields.push(`telephone = $${idx++}`); values.push(telephone) }
    if (ville !== undefined) { fields.push(`ville = $${idx++}`); values.push(ville) }
    if (quartier !== undefined) { fields.push(`quartier = $${idx++}`); values.push(quartier) }

    if (fields.length === 0) return res.status(400).json({ success: false, message: 'Aucun champ à mettre à jour' });

    values.push(req.user.id);
    const query = `UPDATE signal_moi.users SET ${fields.join(', ')} WHERE id = $${idx} RETURNING id, prenom, nom, email, telephone, ville, quartier, role`;
    const result = await db.query(query, values);
    const updated = result.rows[0];
    res.json({ success: true, message: 'Profil mis à jour', user: updated });
  } catch (error) {
    console.error('[AUTH PUT /profile] Erreur:', error.message);
    res.status(500).json({ success: false, message: 'Erreur serveur' });
  }
});

// POST /api/auth/change-password - changer le mot de passe de l'utilisateur connecté
router.post('/change-password', protect, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) return res.status(400).json({ success: false, message: 'Champs requis manquants' });
    const passwordCheck = validatePassword(newPassword);
    if (!passwordCheck.valid) return res.status(400).json({ success: false, message: passwordCheck.message });

    const result = await db.query('SELECT password FROM signal_moi.users WHERE id = $1', [req.user.id]);
    const userRow = result.rows[0];
    if (!userRow) return res.status(404).json({ success: false, message: 'Utilisateur introuvable' });

    const valid = await bcrypt.compare(currentPassword, userRow.password);
    if (!valid) return res.status(401).json({ success: false, message: 'Mot de passe actuel incorrect' });

    const hashed = await bcrypt.hash(newPassword, 12);
    await db.query('UPDATE signal_moi.users SET password = $1 WHERE id = $2', [hashed, req.user.id]);
    res.json({ success: true, message: 'Mot de passe modifié avec succès' });
  } catch (error) {
    console.error('[AUTH POST /change-password] Erreur:', error.message);
    res.status(500).json({ success: false, message: 'Erreur serveur' });
  }
});

// POST /api/auth/google - Authentification via un jeton Google vérifié
router.post('/google', async (req, res) => {
  try {
    const googleToken = String(req.body?.idToken || req.body?.token || '').trim();
    if (!googleToken || googleToken.length > 10000) {
      return res.status(400).json({ success: false, message: 'Jeton Google manquant ou invalide' });
    }
    const allowedGoogleClientIds = [
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_WEB_CLIENT_ID,
      process.env.GOOGLE_ANDROID_CLIENT_ID,
      process.env.GOOGLE_IOS_CLIENT_ID,
      ...String(process.env.GOOGLE_ALLOWED_CLIENT_IDS || '').split(','),
      '912214570168-qdshgsffkan5i3cm107dc45m3lvvc0k8.apps.googleusercontent.com'
    ].map((clientId) => String(clientId || '').trim()).filter(Boolean);
    if (allowedGoogleClientIds.length === 0) {
      return res.status(503).json({ success: false, message: 'La connexion Google doit être configurée sur le serveur (GOOGLE_CLIENT_ID).' });
    }

    let googleProfile;
    try {
      googleProfile = await verifyGoogleIdToken(googleToken, allowedGoogleClientIds);
    } catch (verificationError) {
      if (verificationError.code === 'GOOGLE_KEYS_UNAVAILABLE') {
        return res.status(503).json({ success: false, message: 'Le service Google est temporairement indisponible. Réessayez.' });
      }
      return res.status(401).json({ success: false, message: 'Le jeton Google a expiré ou est invalide. Réessayez.' });
    }
    if (googleProfile.email_verified !== true && googleProfile.email_verified !== 'true') {
      return res.status(401).json({ success: false, message: 'L’adresse e-mail Google n’est pas vérifiée.' });
    }


    const userEmail = cleanEmail(googleProfile.email);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(userEmail)) {
      return res.status(401).json({ success: false, message: 'Le compte Google ne fournit pas une adresse e-mail valide.' });
    }
    const displayName = googleProfile.name || `${googleProfile.given_name || ''} ${googleProfile.family_name || ''}`.trim() || 'Utilisateur Google';
    const userRes = await db.query(
      'SELECT id, email, prenom, nom, role, is_active FROM signal_moi.users WHERE LOWER(email) = LOWER($1)',
      [userEmail]
    );

    let userId;
    let userRole = 'citoyen';
    if (userRes.rows.length > 0) {
      const existingUser = userRes.rows[0];
      if (existingUser.is_active === false) {
        return res.status(401).json({ success: false, message: 'Ce compte est désactivé.' });
      }
      userId = existingUser.id;
      userRole = existingUser.role || 'citoyen';
      await db.query('UPDATE signal_moi.users SET email_verified = true WHERE id = $1', [userId]);
      console.log('[AUTH POST /google] Utilisateur existant connecté via Google:', userEmail);
    } else {
      const CURRENT_TERMS_VERSION = '2026-12-10';
      if (req.body?.acceptTerms !== true || req.body?.acceptedTermsVersion !== CURRENT_TERMS_VERSION) {
        return res.status(400).json({ success: false, code: 'TERMS_ACCEPTANCE_REQUIRED', message: 'Pour créer un compte avec Google, consultez et acceptez les Conditions générales et la Politique de confidentialité.' });
      }
      const nameParts = displayName.trim().split(/\s+/);
      const prenom = nameParts[0] || 'Citoyen';
      const nom = nameParts.slice(1).join(' ') || 'Google';
      const randomPassword = require('crypto').randomBytes(32).toString('hex');
      const hashedPassword = await bcrypt.hash(randomPassword, 12);
      const newUserRes = await db.query(
        `INSERT INTO signal_moi.users
        (email, password, prenom, nom, telephone, role, is_active, email_verified, created_at, updated_at, terms_accepted_version, terms_accepted_at)
        VALUES ($1, $2, $3, $4, '', 'citoyen', true, true, NOW(), NOW(), $5, NOW())
        RETURNING id`,
        [userEmail, hashedPassword, prenom, nom, CURRENT_TERMS_VERSION]
      );
      userId = newUserRes.rows[0].id;
      console.log('[AUTH POST /google] Nouvel utilisateur créé via Google:', userEmail);
    }

    const jwtToken = jwt.sign({ id: userId, email: userEmail, role: userRole }, process.env.JWT_SECRET, { expiresIn: '7d' });
    return res.json({
      success: true,
      message: 'Authentification Google réussie',
      token: jwtToken,
      user: { id: userId, email: userEmail, role: userRole }
    });
  } catch (err) {
    console.error('[AUTH POST /google] Erreur:', err.message);
    return res.status(500).json({ success: false, message: 'Connexion Google temporairement indisponible. Réessayez dans un instant.' });
  }
});

// POST /api/auth/forgot-password - Demander un code de réinitialisation
router.post('/forgot-password', async (req, res) => {
  try {
    const email = cleanEmail(req.body.email);

    if (!email) {
      return res.status(400).json({ success: false, message: 'Email requis' });
    }

    // Vérifier que l'utilisateur existe
    const userResult = await db.query('SELECT id, email, email_verified FROM signal_moi.users WHERE LOWER(email) = LOWER($1)', [email]);
    if (userResult.rows.length === 0) {
      // Ne pas révéler si l'email existe ou non (sécurité)
      return res.json({ success: true, message: 'Si cet email existe, un code a été envoyé' });
    }

    if (!isSmtpConfigured) {
      return res.status(503).json({
        success: false,
        message: 'Le service email SMTP n est pas encore configure. Le code ne peut pas etre envoye.'
      });
    }
    // Générer un code aléatoire
    const crypto = require('crypto');
    const code = crypto.randomInt(100000, 999999).toString();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

    // Créer la table si elle n'existe pas (au premier appel)
    await db.query(`
      CREATE TABLE IF NOT EXISTS signal_moi.password_reset_tokens (
        id SERIAL PRIMARY KEY,
        user_id UUID NOT NULL,
        email VARCHAR(255) NOT NULL,
        code VARCHAR(10) NOT NULL,
        code_hash TEXT,
        expires_at TIMESTAMP NOT NULL,
        used BOOLEAN DEFAULT false,
        created_at TIMESTAMP DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_reset_email ON signal_moi.password_reset_tokens(email);
      ALTER TABLE signal_moi.password_reset_tokens ADD COLUMN IF NOT EXISTS attempts INTEGER NOT NULL DEFAULT 0;
    `);

    // Supprimer les anciens codes pour cet email
    await db.query('DELETE FROM signal_moi.password_reset_tokens WHERE email = $1 AND used = false', [email]);

    // Only a bcrypt hash of the code is persisted. The legacy code column keeps a
    // random placeholder for compatibility with existing database deployments.
    const codeHash = await bcrypt.hash(code, 12);
    const codePlaceholder = crypto.randomBytes(6).toString('base64url');
    await db.query(
      'INSERT INTO signal_moi.password_reset_tokens (user_id, email, code, code_hash, expires_at) VALUES ($1, $2, $3, $4, $5)',
      [userResult.rows[0].id, email, codePlaceholder, codeHash, expiresAt]
    );

    // Envoyer l'email avec le code (simulation - à intégrer avec Nodemailer)
    try {
      await sendSimpleEmail({
        to: email,
        subject: 'Code de reinitialisation Signal-Moi',
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #111827;">
            <h2 style="color: #4f46e5;">Code de reinitialisation</h2>
            <p>Bonjour,</p>
            <p>Votre code pour reinitialiser le mot de passe Signal-Moi est :</p>
            <div style="font-size: 28px; font-weight: 800; letter-spacing: 6px; background: #f3f4f6; padding: 16px; text-align: center; border-radius: 12px;">${code}</div>
            <p>Ce code expire dans 15 minutes.</p>
            <p>Si vous n'avez pas demande cette action, ignorez cet email.</p>
          </div>
        `
      });
    } catch (mailError) {
      console.warn('[FORGOT PASSWORD] Email non envoye:', mailError.message);
      await db.query('DELETE FROM signal_moi.password_reset_tokens WHERE email = $1 AND code_hash = $2 AND used = false', [email, codeHash]).catch(() => {});
      return res.status(502).json({
        success: false,
        message: 'Le code n a pas pu etre envoye par email. Verifiez la configuration SMTP puis reessayez.'
      });
    }
    
    // Réponse sécurisée
    res.json({ success: true, message: 'Si cet email existe, un code a été envoyé' });

  } catch (error) {
    console.error('[AUTH FORGOT PASSWORD] Erreur:', error.message);
    res.status(500).json({ success: false, message: 'Erreur serveur' });
  }
});

// POST /api/auth/verify-reset-code - Vérifier le code
router.post('/verify-reset-code', async (req, res) => {
  try {
    const { email, code } = req.body;

    if (!email || !code) {
      return res.status(400).json({ success: false, message: 'Email et code requis' });
    }

    const result = await db.query(
      'SELECT id, code, code_hash FROM signal_moi.password_reset_tokens WHERE email = $1 AND used = false AND expires_at > NOW() ORDER BY created_at DESC LIMIT 1',
      [email]
    );

    const resetToken = result.rows[0];
    if (!resetToken) {
      return res.status(401).json({ success: false, message: 'Code invalide ou expiré' });
    }
    const attempt = await db.query(
      'UPDATE signal_moi.password_reset_tokens SET attempts = attempts + 1 WHERE id = $1 AND used = false AND expires_at > NOW() AND attempts < 5 RETURNING id',
      [resetToken.id]
    );
    if (attempt.rows.length === 0) {
      return res.status(429).json({ success: false, message: 'Trop de tentatives. Demandez un nouveau code.' });
    }
    const validCode = resetToken.code_hash
      ? await bcrypt.compare(String(code), resetToken.code_hash)
      : resetToken.code === String(code);
    if (!validCode) {
      return res.status(401).json({ success: false, message: 'Code invalide ou expiré' });
    }

    res.json({ success: true, message: 'Code valide' });

  } catch (error) {
    console.error('[AUTH VERIFY RESET CODE] Erreur:', error.message);
    res.status(500).json({ success: false, message: 'Erreur serveur' });
  }
});

// POST /api/auth/reset-password - Réinitialiser le mot de passe
router.post('/reset-password', async (req, res) => {
  try {
    const { email, code, password } = req.body;

    if (!email || !code || !password) {
      return res.status(400).json({ success: false, message: 'Email, code et mot de passe requis' });
    }

    const passwordCheck = validatePassword(password);
    if (!passwordCheck.valid) return res.status(400).json({ success: false, message: passwordCheck.message });

    // Vérifier le code
    const tokenResult = await db.query(
      'SELECT id, user_id, code, code_hash FROM signal_moi.password_reset_tokens WHERE email = $1 AND used = false AND expires_at > NOW() ORDER BY created_at DESC LIMIT 1',
      [email]
    );

    const resetToken = tokenResult.rows[0];
    if (!resetToken) {
      return res.status(401).json({ success: false, message: 'Code invalide ou expiré' });
    }
    const attempt = await db.query(
      'UPDATE signal_moi.password_reset_tokens SET attempts = attempts + 1 WHERE id = $1 AND used = false AND expires_at > NOW() AND attempts < 5 RETURNING id',
      [resetToken.id]
    );
    if (attempt.rows.length === 0) {
      return res.status(429).json({ success: false, message: 'Trop de tentatives. Demandez un nouveau code.' });
    }
    const validCode = resetToken.code_hash
      ? await bcrypt.compare(String(code), resetToken.code_hash)
      : resetToken.code === String(code);
    if (!validCode) {
      return res.status(401).json({ success: false, message: 'Code invalide ou expiré' });
    }

    const claimedToken = await db.query(
      'UPDATE signal_moi.password_reset_tokens SET used = true WHERE id = $1 AND used = false AND attempts <= 5 RETURNING user_id',
      [resetToken.id]
    );
    if (claimedToken.rows.length === 0) {
      return res.status(401).json({ success: false, message: 'Code déjà utilisé ou expiré' });
    }
    const userId = claimedToken.rows[0].user_id;

    // Hasher et mettre à jour le mot de passe
    const hashedPassword = await bcrypt.hash(password, 12);
    await db.query('UPDATE signal_moi.users SET password = $1 WHERE id = $2', [hashedPassword, userId]);

    res.json({ success: true, message: 'Mot de passe réinitialisé avec succès' });

  } catch (error) {
    console.error('[AUTH RESET PASSWORD] Erreur:', error.message);
    res.status(500).json({ success: false, message: 'Erreur serveur' });
  }
});

module.exports = router;