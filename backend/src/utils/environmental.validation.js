const CATEGORIES = new Set(['dechets', 'eau', 'biodiversite', 'foret', 'pollution', 'erosion', 'climat', 'autre']);
const STATUSES = new Set(['nouveau', 'en_verification', 'confirme', 'transmis', 'en_cours', 'resolu', 'rejete']);
const PRIVILEGED_ROLES = new Set(['admin', 'administrateur', 'environnement', 'environnementaliste', 'coordinateur_vert', 'relais_vert']);
const normalizeRole = (role) => String(role || '').trim().toLowerCase();
const canManage = (user) => PRIVILEGED_ROLES.has(normalizeRole(user?.role));
const GLOBAL_ROLES = new Set(['admin', 'administrateur', 'environnement']);
const ROLE_CAPABILITIES = {
  admin: ['alerts:read', 'alerts:manage', 'ecology:read', 'ecology:write', 'ecology:verify', 'reports:read', 'field:submit', 'team:read'],
  administrateur: ['alerts:read', 'alerts:manage', 'ecology:read', 'ecology:write', 'ecology:verify', 'reports:read', 'field:submit', 'team:read'],
  environnement: ['alerts:read', 'alerts:manage', 'ecology:read', 'ecology:write', 'ecology:verify', 'reports:read', 'field:submit', 'team:read'],
  environnementaliste: ['alerts:read', 'ecology:read', 'ecology:write', 'ecology:verify', 'reports:read', 'field:submit'],
  coordinateur_vert: ['alerts:read', 'alerts:manage', 'ecology:read', 'reports:read', 'field:submit', 'team:read'],
  relais_vert: ['alerts:read', 'field:submit']
};
const isGlobalManager = (user) => GLOBAL_ROLES.has(normalizeRole(user?.role));
const getAssignedCommune = (user) => {
  const value = cleanText(user?.quartier, 120);
  if (!value || ['non renseigne', 'non renseigné', '—', '-', 'aucun'].includes(value.toLowerCase())) return null;
  return value;
};
const getAccessScope = (user) => ({
  global: isGlobalManager(user),
  commune: isGlobalManager(user) ? null : getAssignedCommune(user)
});
const hasCapability = (user, capability) =>
  (ROLE_CAPABILITIES[normalizeRole(user?.role)] || []).includes(capability);
const normalizeTerritory = (value) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
const canAccessCommune = (user, commune) => {
  const scope = getAccessScope(user);
  return scope.global || (!!scope.commune && normalizeTerritory(scope.commune) === normalizeTerritory(commune));
};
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
module.exports = { validateReport, canManage, cleanText, CATEGORIES, STATUSES, getAccessScope, hasCapability, canAccessCommune, getAssignedCommune };
