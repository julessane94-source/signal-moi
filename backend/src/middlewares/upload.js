const multer = require('multer');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const fs = require('fs');

// Option S3
const USE_S3 = process.env.USE_S3 === 'true';
let s3 = null;
let multerS3 = null;
if (USE_S3) {
  s3 = require('aws-sdk/clients/s3');
  multerS3 = require('multer-s3');
}

// Configuration du stockage
const uploadsRoot = path.resolve(__dirname, '..', '..', 'uploads');
let storage;
if (USE_S3 && s3 && multerS3) {
  const accessKeyId = process.env.AWS_ACCESS_KEY_ID || process.env.S3_ACCESS_KEY_ID;
  const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY || process.env.S3_SECRET_ACCESS_KEY;
  if (!process.env.S3_BUCKET || !accessKeyId || !secretAccessKey) {
    throw new Error('USE_S3=true nécessite S3_BUCKET, S3_ACCESS_KEY_ID et S3_SECRET_ACCESS_KEY.');
  }
  const s3client = new s3({
    accessKeyId,
    secretAccessKey,
    endpoint: process.env.S3_ENDPOINT || undefined,
    region: process.env.S3_REGION || process.env.AWS_REGION || 'auto',
    signatureVersion: 'v4',
    s3ForcePathStyle: Boolean(process.env.S3_ENDPOINT)
  });

  storage = multerS3({
    s3: s3client,
    bucket: process.env.S3_BUCKET,
    // Les fichiers restent prives par defaut. Une ACL publique doit etre explicite et reservee aux medias publics.
    acl: process.env.S3_ACL || 'private',
    contentType: multerS3.AUTO_CONTENT_TYPE,
    key: (req, file, cb) => {
      const uniqueName = `${uuidv4()}${path.extname(file.originalname)}`;
      let prefix = 'temp/';
      if (req.baseUrl.includes('signalements')) prefix = 'signalements/';
      if (req.baseUrl.includes('profile')) prefix = 'profiles/';
      cb(null, `${prefix}${uniqueName}`);
    }
  });
} else {
  storage = multer.diskStorage({
    destination: (req, file, cb) => {
      let uploadPath = path.join(uploadsRoot, 'temp');
      if (req.baseUrl.includes('signalements')) {
        uploadPath = path.join(uploadsRoot, 'signalements');
      } else if (req.baseUrl.includes('profile')) {
        uploadPath = path.join(uploadsRoot, 'profiles');
      }

      // Créer le dossier s'il n'existe pas
      if (!fs.existsSync(uploadPath)) {
        fs.mkdirSync(uploadPath, { recursive: true });
      }

      cb(null, uploadPath);
    },
    filename: (req, file, cb) => {
      const uniqueName = `${uuidv4()}${path.extname(file.originalname)}`;
      cb(null, uniqueName);
    }
  });
}

// Filtre des fichiers
const fileFilter = (req, file, cb) => {
  const defaultTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/bmp', 'image/tiff', 'image/heic', 'image/heif', 'image/avif', 'audio/mpeg', 'audio/wav', 'audio/mp4', 'audio/aac', 'audio/ogg', 'audio/flac', 'audio/amr', 'audio/x-ms-wma', 'video/mp4', 'video/webm', 'video/ogg', 'video/quicktime', 'video/x-matroska', 'video/x-msvideo', 'video/3gpp', 'video/3gpp2', 'video/mpeg', 'video/mp2t', 'video/x-flv', 'video/x-ms-wmv', 'application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'application/vnd.oasis.opendocument.text', 'application/vnd.oasis.opendocument.spreadsheet', 'application/vnd.oasis.opendocument.presentation', 'application/rtf', 'text/rtf', 'text/plain', 'text/csv'];
  const allowedTypes = process.env.ALLOWED_FILE_TYPES ? process.env.ALLOWED_FILE_TYPES.split(',').map(t => t.trim()) : defaultTypes;

  const ext = path.extname(file.originalname || '').toLowerCase();
  const acceptedExtensions = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp', '.tif', '.tiff', '.heic', '.heif', '.avif', '.mp3', '.wav', '.m4a', '.aac', '.ogg', '.oga', '.opus', '.flac', '.amr', '.wma', '.mp4', '.webm', '.mov', '.m4v', '.mkv', '.avi', '.3gp', '.3g2', '.mpeg', '.mpg', '.ts', '.mts', '.m2ts', '.flv', '.wmv', '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.odt', '.ods', '.odp', '.rtf', '.txt', '.csv'];
  const isSupportedMime = /^(image|audio|video)\//.test(file.mimetype || '') || /^(application\/(pdf|msword|vnd\.|rtf|octet-stream)|text\/(plain|csv|rtf))/.test(file.mimetype || '');

  // Refuser les extensions inconnues : le nom de fichier seul ne constitue pas un type autorisé.
  if (allowedTypes.includes(file.mimetype) || (isSupportedMime && acceptedExtensions.includes(ext))) {
    cb(null, true);
  } else {
    cb(new Error('Type de fichier non supporté'), false);
  }
};

const uploadLimits = {
  files: parseInt(process.env.MAX_FILE_COUNT) || 5, // Maximum files
  // Plafond transport commun, avant même la validation métier : évite les uploads illimités.
  fileSize: Number(process.env.MAX_UPLOAD_SIZE) > 0 ? Number(process.env.MAX_UPLOAD_SIZE) : 150 * 1024 * 1024
};

// Configuration multer
const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: uploadLimits
});

// Middleware pour gérer les erreurs d'upload
const handleUploadError = (err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE' || err.code === 'FILE_TOO_LARGE') {
      return res.status(400).json({ error: 'Fichier trop volumineux.' });
    }
    if (err.code === 'LIMIT_FILE_COUNT') {
      return res.status(400).json({ error: 'Trop de fichiers. Maximum 5 fichiers.' });
    }
    return res.status(400).json({ error: err.message });
  }
  if (err) {
    return res.status(400).json({ error: err.message });
  }
  next();
};

// Upload single file
const uploadSingle = (fieldName) => {
  return [upload.single(fieldName), handleUploadError];
};

// Upload multiple files
const uploadMultiple = (fieldName, maxCount = 5) => {
  return [upload.array(fieldName, maxCount), handleUploadError];
};

// Upload fields
const uploadFields = (fields) => {
  return [upload.fields(fields), handleUploadError];
};

module.exports = {
  uploadSingle,
  uploadMultiple,
  uploadFields,
  handleUploadError
};
