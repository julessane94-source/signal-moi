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
module.exports = { validateReport, canManage, cleanText, CATEGORIES, STATUSES };
