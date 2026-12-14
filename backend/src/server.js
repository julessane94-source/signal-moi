require('dotenv').config();
const express = require('express');
const cors = require('cors');
const compression = require('compression');
const helmet = require('helmet');
const http = require('http');
const socketIO = require('socket.io');
const db = require('./config/database');
const { setupSocket } = require('./socket/socket.handler');
const { initializeDatabase } = require('./config/database-init');
const SiteConfig = require('./models/SiteConfig');
const { securityHeaders, authLimiter } = require('./middlewares/security');

// Refuser un démarrage de production incomplet : aucun secret ne doit avoir de repli.
console.log('🔍 Vérification des variables d\'environnement...');
const requiredEnvVars = ['JWT_SECRET'];
if (!process.env.SIGNAL_MOI_DATABASE_URL && !process.env.DATABASE_URL) {
    throw new Error("Variable d'environnement requise absente: SIGNAL_MOI_DATABASE_URL ou DATABASE_URL");
}
requiredEnvVars.forEach(varName => {
    if (!process.env[varName]) {
        if (process.env.NODE_ENV === 'production') {
            throw new Error(`Variable d'environnement requise absente: ${varName}`);
        }
        console.warn(`⚠️  WARNING: ${varName} n'est pas défini.`);
    } else {
        console.log(`✅ ${varName}: Défini`);
    }
});

const authRoutes = require('./routes/auth.routes');
const adminRoutes = require('./routes/admin.routes');
const campagneRoutes = require('./routes/campagne.routes');
const plaidoyerRoutes = require('./routes/plaidoyer.routes');
const signalementRoutes = require('./routes/signalement.routes');
const citizenRoutes = require('./routes/citizen.routes');
const initRoutes = require('./routes/init.routes');
const pagesRoutes = require('./routes/pages.routes');
const contactRoutes = require('./routes/contact.routes');
const collaboratorRoutes = require('./routes/collaborator.routes');
const lawEnforcementRoutes = require('./routes/law-enforcement.routes');
const statisticsRoutes = require('./routes/statistics');
const postsRoutes = require('./routes/posts.routes');
const accountRoutes = require('./routes/account');
const environmentalRoutes = require('./routes/environmental.routes');
const environmentalObservatoryRoutes = require('./routes/environmental.observatory.routes');
const environmentalOperationsRoutes = require('./routes/environmental.operations.routes');
const healthRoutes = require('./routes/health.routes');
const mapModerationRoutes = require('./routes/map-moderation.routes');
const womenRoutes = require('./routes/women.routes');
const womenDirectoryRoutes = require('./routes/women.directory.routes');
const womenElectionsRoutes = require('./routes/women.elections.routes');
const { runClimateNotifications } = require('./services/environmental-climate.service');

const app = express();
// Render termine TLS et transmet l'IP client via un seul proxy de confiance.
app.set('trust proxy', 1);

const allowedOrigins = [
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://localhost:3001',
    'https://signal-moi.sn',
    'https://www.signal-moi.sn',
    'https://signal-moi.vercel.app',
    process.env.FRONTEND_URL
].filter(Boolean);

const isAllowedOrigin = (origin) => {
    if (!origin || allowedOrigins.includes(origin)) return true;
    // Autoriser uniquement les previews Vercel de ce projet et de cette équipe.
    // Les domaines externes et les autres projets Vercel restent refusés.
    return /^https:\/\/signal-[a-z0-9-]+-julessane94-8356s-projects\.vercel\.app$/i.test(origin);
};

const corsOriginCallback = (origin, callback) => {
    const allowed = isAllowedOrigin(origin);
    console.log('[CORS ORIGIN CHECK]', JSON.stringify({ origin: origin || null, allowed }));
    if (allowed) return callback(null, true);
    return callback(new Error(`Origine CORS non autorisee: ${origin}`));
};

const corsOptions = {
    origin: corsOriginCallback,
    credentials: true,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type', 'Accept'],
    optionsSuccessStatus: 204,
    maxAge: 86400
};

// Diagnostic temporaire des créations de campagnes : journaliser avant CORS,
// car le middleware CORS répond lui-même aux requêtes OPTIONS avant le logger général.
app.use((req, res, next) => {
    if (req.path === '/api/collaborator/campaigns' && ['OPTIONS', 'POST'].includes(req.method)) {
        const trace = {
            timestamp: new Date().toISOString(),
            method: req.method,
            origin: req.headers.origin || null,
            requestedMethod: req.headers['access-control-request-method'] || null,
            requestedHeaders: req.headers['access-control-request-headers'] || null,
            contentType: req.headers['content-type'] || null,
            contentLength: req.headers['content-length'] || null
        };
        console.log('[CAMPAIGN NETWORK TRACE]', JSON.stringify(trace));
        res.on('finish', () => {
            console.log('[CAMPAIGN NETWORK RESPONSE]', JSON.stringify({
                ...trace,
                status: res.statusCode,
                allowOrigin: res.getHeader('Access-Control-Allow-Origin') || null,
                allowMethods: res.getHeader('Access-Control-Allow-Methods') || null,
                allowHeaders: res.getHeader('Access-Control-Allow-Headers') || null,
                allowCredentials: res.getHeader('Access-Control-Allow-Credentials') || null
            }));
        });
    }
    next();
});

// CORS - permettre les requêtes depuis Vercel
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));
app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(securityHeaders);
app.use(compression({
    threshold: 1024,
    filter: (req, res) => {
        if (req.headers['x-no-compression']) return false;
        return compression.filter(req, res);
    }
}));
app.use(express.json({ limit: '8mb' })); // Images base64 jusqu’à 5 Mo + champs du formulaire

// Middleware de logging pour toutes les requêtes (sauf health checks)
app.use((req, res, next) => {
    // Ignorer les logs pour health checks
    if (req.path === '/' && (req.method === 'GET' || req.method === 'HEAD')) {
        return next();
    }
    if (req.path === '/api/health') {
        return next();
    }
    
    const authHeader = req.header('Authorization');
    const authStatus = authHeader ? '✅ Présent' : '❌ Manquant';
    console.log(`📨 [${new Date().toISOString()}] ${req.method} ${req.path}`);
    console.log(`   Headers: Authorization=${authStatus}`);
    next();
});

// Routes protégées et publiques
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/auth', accountRoutes); // Routes de compte (suppression, etc.)
app.use('/api/admin', adminRoutes);
app.use('/api/campagnes', campagneRoutes);
app.use('/api/signalements', signalementRoutes);
app.use('/api/plaidoyers', plaidoyerRoutes);
app.use('/api/citizen', citizenRoutes);
if (process.env.NODE_ENV === 'development') {
    app.use('/api/init', initRoutes);
}
app.use('/api/pages', pagesRoutes); // Routes PUBLIQUES pour les pages du site
app.use('/api/contact', contactRoutes); // Formulaire de contact PUBLIQUE
app.use('/api/collaborator', collaboratorRoutes); // Dashboard collaborateur (ONG/Association)
app.use('/api/law-enforcement', lawEnforcementRoutes); // Dashboard police/gendarmerie
app.use('/api/statistics', statisticsRoutes); // Statistiques pour admin et collaborateur
app.use('/api/posts', postsRoutes); // Blog posts
app.use('/api/environmental', environmentalRoutes.router); // Registre Signal-Moi Vert, indépendant du circuit Police
app.use('/api/environmental', environmentalObservatoryRoutes); // Cartographie, biodiversité, relevés et rapports
app.use('/api/environmental', environmentalOperationsRoutes); // Missions synchronisées et alertes climatiques
app.use('/api/health', healthRoutes); // Santé communautaire, annuaire, campagnes et observatoire
app.use('/api/admin/map-moderation', mapModerationRoutes); // Retrait cartographique réversible
app.use('/api/women', womenRoutes); // Participation des femmes : consultations, contributions et suivi
app.use('/api/women', womenDirectoryRoutes); // Répertoire, représentantes et canal confidentiel
app.use('/api/women/elections', womenElectionsRoutes); // Veille citoyenne électorale des femmes

// Debug routes (dev only)
if (process.env.NODE_ENV === 'development') {
    const debugRoutes = require('./routes/debug.routes');
    app.use('/api/debug', debugRoutes);
}

// Health check endpoint (PUBLIC)
app.get('/api/health', (req, res) => {
    res.json({ 
        status: 'OK', 
        message: 'Backend fonctionne', 
        timestamp: new Date().toISOString(),
        port: process.env.PORT || 8080,
        environment: process.env.NODE_ENV || 'development'
    });
});

// Endpoint racine (PUBLIC)
app.get('/', (req, res) => {
    res.status(200).json({ 
        message: 'Service disponible',
        status: 'running',
        version: '1.0.0',
        timestamp: new Date().toISOString()
    });
});

// HEAD / (PUBLIC - pour les health checks)
app.head('/', (req, res) => {
    res.status(200).send();
});

// Servir les fichiers statiques (uploads)
const path = require('path');
const mediaCacheHeader = 'public, max-age=31536000, immutable';
const logoCacheHeader = 'public, max-age=300, stale-while-revalidate=86400';

const getLogoMimeType = (filename = '') => {
    const lower = String(filename).toLowerCase();
    if (lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.jfif') || lower.endsWith('.jpe')) return 'image/jpeg';
    if (lower.endsWith('.gif')) return 'image/gif';
    if (lower.endsWith('.webp')) return 'image/webp';
    if (lower.endsWith('.svg')) return 'image/svg+xml';
    return 'image/png';
};

app.get('/uploads/logo', async (req, res, next) => {
    try {
        const logo = await SiteConfig.getLogoBinary();
        if (!logo?.logo_data) return next();
        res.setHeader('Content-Type', getLogoMimeType(logo.logo_filename));
        res.setHeader('Content-Length', logo.logo_data.length);
        res.setHeader('Cache-Control', logoCacheHeader);
        return res.send(logo.logo_data);
    } catch (err) {
        console.error('[UPLOAD LOGO] Erreur de récupération du logo:', err);
        next(err);
    }
});

app.use('/uploads', (req, res, next) => {
    if (req.path.startsWith('/signalements/')) {
        return res.status(403).json({ error: 'Accès aux preuves via une route authentifiée requis' });
    }
    next();
}, express.static(path.join(__dirname, '../uploads'), {
    maxAge: '365d',
    immutable: true,
    etag: true,
    lastModified: true,
    setHeaders: (res) => {
        res.setHeader('Cache-Control', mediaCacheHeader);
    }
}));

// Fallback: si le fichier n'existe pas dans le dossier local, servir depuis la base de données
app.get('/uploads/*', async (req, res, next) => {
    try {
        const filePath = req.path.replace(/^\/+/, '');
        if (filePath.startsWith('uploads/signalements/')) {
            return res.status(403).json({ error: 'Accès aux preuves via une route authentifiée requis' });
        }
        const result = await db.query(
            'SELECT mime_type, file_data FROM signal_moi.fichiers WHERE chemin = $1 LIMIT 1',
            [filePath]
        );
        const file = result.rows[0];
        if (!file || !file.file_data) {
            // If the requested file is a campaign image and not found, return a small SVG placeholder
            if (filePath.startsWith('uploads/campagnes/')) {
                const svg = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns='http://www.w3.org/2000/svg' width='800' height='450' viewBox='0 0 800 450'>\n  <rect width='100%' height='100%' fill='#f3f4f6'/>\n  <g fill='#e11d48' font-family='Arial, Helvetica, sans-serif' font-size='32' text-anchor='middle'>\n    <text x='50%' y='45%' fill='#ef4444' font-weight='700'>Image indisponible</text>\n    <text x='50%' y='62%' fill='#6b7280' font-size='18'>Campagne — image manquante</text>\n  </g>\n</svg>`;
                res.type('image/svg+xml');
                return res.send(svg);
            }
            return next();
        }
        if (file.mime_type) {
            res.type(file.mime_type);
        }
        res.setHeader('Cache-Control', mediaCacheHeader);
        return res.send(file.file_data);
    } catch (err) {
        console.error('[UPLOAD FALLBACK] Erreur de récupération du fichier depuis la base de données:', err);
        next(err);
    }
});

// Ensure uploads directories exist at startup to avoid missing-folder issues
const fs = require('fs');
const uploadsRoot = path.join(__dirname, '..', 'uploads');
const requiredDirs = ['signalements', 'profiles', 'temp', 'campagnes', 'logos'];
try {
    if (!fs.existsSync(uploadsRoot)) {
        fs.mkdirSync(uploadsRoot, { recursive: true });
        console.log(`✅ Created uploads root at ${uploadsRoot}`);
    }
    requiredDirs.forEach(d => {
        const p = path.join(uploadsRoot, d);
        if (!fs.existsSync(p)) {
            fs.mkdirSync(p, { recursive: true });
            console.log(`✅ Created uploads directory: ${p}`);
        }
    });
} catch (err) {
    console.error('❌ Failed to ensure uploads directories exist:', err.message);
}

// 404 Handler
app.use((req, res) => {
    res.status(404).json({ 
        error: 'Endpoint non trouve', 
        path: req.path,
        method: req.method
    });
});

// Error Handler
app.use((err, req, res, next) => {
    console.error('❌ Erreur serveur:', err.message);
    res.status(err.status || 500).json({ 
        error: 'Erreur serveur interne',
        message: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
});

const PORT = process.env.PORT || 8080;

// Créer serveur HTTP pour socket.io
const server = http.createServer(app);

// Initialiser socket.io
const io = socketIO(server, {
    cors: {
        origin: corsOriginCallback,
        credentials: true
    },
    transports: ['websocket', 'polling'],
    // High-definition live frames and short video chunks can exceed Socket.IO's
    // default 1 MB payload limit.
    maxHttpBufferSize: 8e6
});

// Configurer les handlers socket
setupSocket(io);
// Rendre l'objet io accessible depuis les routes via global.io
global.io = io;

// Initialiser la base de données puis démarrer le serveur
const startServer = async () => {
    try {
        await initializeDatabase();
        // Détection des alertes météo toutes les 3 heures pour les communes auxquelles
        // les utilisateurs se sont abonnés. Les contraintes uniques évitent les doublons.
        const climateTimer = setInterval(() => runClimateNotifications().catch((error) => console.error('[VERT CLIMATE JOB]', error.message)), 3 * 60 * 60 * 1000);
        if (typeof climateTimer.unref === 'function') climateTimer.unref();
        setTimeout(() => runClimateNotifications().catch((error) => console.error('[VERT CLIMATE JOB]', error.message)), 15000).unref?.();
        
        // Démarrer le serveur
        server.listen(PORT, '0.0.0.0', () => {
            console.log(`\n✅ Serveur démarré sur le port ${PORT}`);
            console.log(`📡 Frontend URL configurée: ${process.env.FRONTEND_URL || 'non défini'}`);
            console.log(`🌍 Environnement: ${process.env.NODE_ENV || 'development'}`);
            console.log(`🔌 Socket.io initialisé`);
            console.log(`📊 Timestamp démarrage: ${new Date().toISOString()}\n`);
        });
    } catch (err) {
        console.error('❌ Erreur au démarrage du serveur :', err);
        process.exit(1);
    }
};

startServer();
