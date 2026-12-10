import axios from 'axios'
import { API_URL } from '../config/env'
import { getSession } from './storage'

export const api = axios.create({
  baseURL: API_URL,
  timeout: 20000,
  headers: {
    Accept: 'application/json'
  }
})

api.interceptors.request.use(async (config) => {
  const { token } = await getSession()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

export async function login(email, password) {
  const { data } = await api.post('/auth/login', { email, password })
  return data
}

export async function loginWithGoogle(idToken, acceptedTermsVersion) {
  const { data } = await api.post('/auth/google', { token: idToken, credential: idToken, idToken, acceptTerms: Boolean(acceptedTermsVersion), acceptedTermsVersion })
  return data
}

export async function register(payload) {
  const { data } = await api.post('/auth/register', payload)
  return data
}

export async function forgotPassword(email) {
  const { data } = await api.post('/auth/forgot-password', { email })
  return data
}

export async function verifyResetCode(email, code) {
  const { data } = await api.post('/auth/verify-reset-code', { email, code })
  return data
}

export async function resetPassword(email, code, password) {
  const { data } = await api.post('/auth/reset-password', { email, code, password })
  return data
}

export async function getMe() {
  const { data } = await api.get('/auth/me')
  return data
}

export async function getHomeContent() {
  const { data } = await api.get('/pages/home')
  return data
}

export async function checkBackendConnection() {
  const { data } = await api.get('/auth/site-config')
  return data
}

export async function getSiteConfig() {
  const { data } = await api.get('/auth/site-config')
  return data
}

export async function getLogoFromDatabase() {
  const { data } = await api.get('/pages/logo')
  return data
}

export async function getCampagnes() {
  const { data } = await api.get('/campagnes')
  return data
}

export async function joinCampagne(id) {
  const { data } = await api.post(`/campagnes/${id}/inscrire`)
  return data
}

export async function getCampaignRegistrationStatus(id) {
  const { data } = await api.get(`/campagnes/${id}/inscrit`)
  return data
}

export async function getCitizenDashboard() {
  const { data } = await api.get('/citizen/dashboard')
  return data
}

export async function getCitizenSignalements() {
  const { data } = await api.get('/citizen/signalements')
  return data
}

export async function getPoliceDashboard() {
  const { data } = await api.get('/law-enforcement/dashboard')
  return data
}

export async function getPoliceAlerts() {
  const { data } = await api.get('/law-enforcement/alerts')
  return data
}

export async function getPoliceStatistics() {
  const { data } = await api.get('/law-enforcement/statistics')
  return data
}

export async function getPoliceOfficers() {
  const { data } = await api.get('/signalements/policiers')
  return Array.isArray(data) ? data : (data.policiers || data.data || [])
}

export async function transferSignalement(caseId, policeId) {
  const { data } = await api.post(`/signalements/${caseId}/transfert`, { police_id: policeId })
  return data
}

export async function getCollaboratorDashboard() {
  const { data } = await api.get('/collaborator/dashboard')
  return data
}

export async function getCollaboratorStatistics() {
  const { data } = await api.get('/collaborator/statistics')
  return data
}

export async function getAdminDashboard() {
  const { data } = await api.get('/admin/statistics')
  return data
}

export async function getAdminSignalements() {
  const { data } = await api.get('/admin/signalements')
  return data
}

export async function getAdminUsers() {
  const { data } = await api.get('/admin/users')
  return data
}

export async function createAdminUser(payload) {
  const { data } = await api.post('/admin/users', payload)
  return data
}

export async function updateAdminUser(id, payload) {
  const { data } = await api.put(`/admin/users/${id}`, payload)
  return data
}

export async function updateAdminUserSignalementTypes(id, signalementTypes) {
  const { data } = await api.put(`/admin/users/${id}/signalement-types`, { signalementTypes })
  return data
}

export async function getAdminSignalementTypes() {
  const { data } = await api.get('/admin/signalement-types')
  return data
}

export async function deleteAdminUser(id) {
  const { data } = await api.delete(`/admin/users/${id}`)
  return data
}

export async function getAdminCampagnes() {
  const { data } = await api.get('/admin/campagnes')
  return data
}

export async function deleteAdminSignalement(id) {
  const { data } = await api.delete(`/admin/signalements/${id}`)
  return data
}

export async function deleteAdminCampagne(id) {
  const { data } = await api.delete(`/admin/campagnes/${id}`)
  return data
}

export async function getAdminOverview() {
  const [stats, users, campagnes, signalements] = await Promise.allSettled([
    api.get('/admin/statistics'),
    api.get('/admin/users'),
    api.get('/admin/campagnes'),
    api.get('/admin/signalements')
  ])

  const usersData = users.status === 'fulfilled' ? users.value.data : []
  const campagnesData = campagnes.status === 'fulfilled' ? campagnes.value.data : []
  const signalementsData = signalements.status === 'fulfilled' ? signalements.value.data : []
  const statsData = stats.status === 'fulfilled' ? stats.value.data : {}

  const userList = usersData.users || usersData.data || usersData || []
  const campagneList = campagnesData.campagnes || campagnesData.data || campagnesData || []
  const signalementList = signalementsData.signalements || signalementsData.data || signalementsData || []

  return {
    ...statsData,
    totalUsers: Array.isArray(userList) ? userList.length : Number(statsData.totalUsers || 0),
    totalCampagnes: Array.isArray(campagneList) ? campagneList.length : Number(statsData.totalCampagnes || 0),
    totalSignalements: Array.isArray(signalementList) ? signalementList.length : Number(statsData.totalSignalements || statsData.total || 0),
    users: userList,
    campagnes: campagneList,
    signalements: signalementList
  }
}

export async function getCompleteStatistics() {
  const [overview, byType, byGender, byAge] = await Promise.allSettled([
    api.get('/statistics/overview'),
    api.get('/statistics/by-type'),
    api.get('/statistics/by-gender'),
    api.get('/statistics/by-age')
  ])
  return {
    overview: overview.status === 'fulfilled' ? overview.value.data : { totalSignalements: 0, statusDistribution: [], topTypes: [], monthlyTrend: [] },
    byType: byType.status === 'fulfilled' ? byType.value.data : { data: [] },
    byGender: byGender.status === 'fulfilled' ? byGender.value.data : { data: [] },
    byAge: byAge.status === 'fulfilled' ? byAge.value.data : { data: [] }
  }
}

export async function updateProfile(payload) {
  const { data } = await api.put('/auth/profile', payload)
  return data
}

export async function getAllSignalements() {
  const { data } = await api.get('/signalements')
  return data
}

export async function getLiveSessions() {
  const { data } = await api.get('/signalements/live-sessions')
  return data
}

export async function savePoliceStationLocation(latitude, longitude) {
  const { data } = await api.put('/law-enforcement/station-location', { latitude, longitude })
  return data
}

export async function sendLiveSession(payload) {
  const { data } = await api.post('/signalements/live-session', payload)
  return data
}

export async function createSignalement(payload) {
  const form = new FormData()
  Object.entries(payload).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return
    if (key === 'files') {
      value.forEach((file, index) => {
        const cleanUri = String(file.uri || '').split(/[?#]/)[0]
        const extension = cleanUri.includes('.') ? cleanUri.split('.').pop().toLowerCase() : ''
        const fallbackMime = {
          jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
          mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm',
          mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav'
        }[extension] || 'application/octet-stream'
        const declaredType = String(file.mimeType || file.type || '')
        const mimeType = declaredType.includes('/')
          ? declaredType
          : (declaredType === 'video' ? (fallbackMime.startsWith('video/') ? fallbackMime : 'video/mp4')
            : declaredType === 'audio' ? (fallbackMime.startsWith('audio/') ? fallbackMime : 'audio/mp4')
              : declaredType === 'image' ? (fallbackMime.startsWith('image/') ? fallbackMime : 'image/jpeg') : fallbackMime)
        const name = file.fileName || file.filename || file.name || `preuve-${index + 1}.${extension || (mimeType.startsWith('video/') ? 'mp4' : 'jpg')}`
        form.append('fichiers', { uri: file.uri, name, type: mimeType })
      })
      return
    }
    form.append(key, String(value))
  })
  // Axios/React Native ajoute lui-même le boundary multipart nécessaire.
  const { data } = await api.post('/signalements', form)
  return data
}
export async function takePoliceAction(caseId, action = 'intervenir') {
  const { data } = await api.post(`/law-enforcement/case/${caseId}/take-action`, { action })
  return data
}

export async function updatePoliceCaseStatus(caseId, status) {
  const { data } = await api.put(`/law-enforcement/case/${caseId}/status`, { status })
  return data
}

export async function followCase(caseId) {
  const { data } = await api.post('/collaborator/follow', { caseId })
  return data
}

export async function getCollaboratorSignalements() {
  const { data } = await api.get('/collaborator/signalements')
  return data
}

export async function getCollaboratorCampaigns() {
  const { data } = await api.get('/collaborator/campaigns')
  return data
}

export async function createCollaboratorCampaign(payload) {
  const { data } = await api.post('/collaborator/campaigns', payload)
  return data
}

export async function getCampaignRegistrants(id) {
  const { data } = await api.get(`/campagnes/${id}/inscrits`)
  return data
}

export async function getPlaidoyers() {
  const { data } = await api.get('/plaidoyers')
  return data
}

export async function createPlaidoyer(payload) {
  const { data } = await api.post('/plaidoyers', payload)
  return data
}

export async function getPlaidoyerSignatures(id) {
  const { data } = await api.get(`/plaidoyers/${id}/signatures`)
  return data
}

export async function sendContactMessage(payload) {
  const { data } = await api.post('/contact/send', payload)
  return data
}
