import { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react'
import { useRouter } from 'next/router'
import axios from 'axios'
import { API_BASE } from '../config/api'
import { toast } from 'react-toastify'

const AuthContext = createContext()
export const useAuth = () => useContext(AuthContext)

const normalizeRole = (role) => {
  const value = String(role || '').trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ')
  if (['admin', 'administrateur'].includes(value)) return 'admin'
  // Les libellés historiques du compte commissariat doivent ouvrir le même espace.
  if (['commissariat', 'commissaire', 'compte commissariat'].includes(value)) return 'commissariat'
  if (['police', 'policier', 'gendarmerie', 'force ordre'].includes(value)) return 'police'
  if (['collaborateur', 'collaborator'].includes(value)) return 'collaborateur'
  // Les rôles de l'Observatoire Vert doivent conserver leur identité à la connexion.
  if (['environnement', 'responsable environnement', 'responsable environnemental'].includes(value)) return 'environnement'
  if (['environnementaliste', 'environmentalist'].includes(value)) return 'environnementaliste'
  if (['coordinateur vert', 'coordinateur environnement'].includes(value)) return 'coordinateur_vert'
  if (['relais vert', 'agent relais vert', 'relais environnemental'].includes(value)) return 'relais_vert'
  if (['relais sante', 'relais santé'].includes(value)) return 'relais_sante'
  if (['agent sante', 'agent santé'].includes(value)) return 'agent_sante'
  if (['responsable sante', 'responsable santé'].includes(value)) return 'responsable_sante'
  if (['sante', 'santé'].includes(value)) return 'sante'
  if (['participante'].includes(value)) return 'participante'
  if (['representante', 'représentante'].includes(value)) return 'representante'
  if (['facilitatrice'].includes(value)) return 'facilitatrice'
  if (['moderatrice', 'modératrice'].includes(value)) return 'moderatrice'
  if (['point focal voix femmes', 'point focal voix des femmes'].includes(value)) return 'point_focal_voix_femmes'
  if (['responsable national voix femmes', 'responsable national voix des femmes'].includes(value)) return 'responsable_national_voix_femmes'
  if (['citoyen', 'citizen', 'user'].includes(value)) return 'citoyen'
  return value
}

const normalizeUser = (userData) => userData ? { ...userData, role: normalizeRole(userData.role) } : null
// use central API base
const API_URL = API_BASE

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const router = useRouter()

  useEffect(() => {
    const token = localStorage.getItem('token')
    if (token) {
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`
      fetchUser()
    } else {
      setLoading(false)
    }
  }, [])

  const fetchUser = useCallback(async () => {
    try {
      const response = await axios.get(`${API_URL}/api/auth/profile`)
      // API returns { success: true, user: { ... } }
      const payload = response.data
      if (payload) {
        setUser(normalizeUser(payload.user || payload))
      } else {
        setUser(null)
      }
    } catch (error) {
      const status = error.response?.status
      if (status === 401 || status === 404) {
        // Seuls un jeton refusé ou un compte introuvable invalident la session.
        localStorage.removeItem('token')
        localStorage.removeItem('signal-moi-auth-provider')
        localStorage.removeItem('signal-moi-google-email')
        delete axios.defaults.headers.common['Authorization']
        setUser(null)
      } else {
        // Une panne réseau ou une erreur serveur temporaire ne doit pas
        // déconnecter l'utilisateur ni supprimer son jeton valide.
        console.warn('[Auth] Vérification temporairement indisponible; session conservée.', error.message)
      }
    } finally {
      setLoading(false)
    }
  }, [])

  // Un administrateur peut désactiver un compte pendant qu'il est connecté.
  // La session locale est alors retirée au retour dans l'onglet, et au plus
  // tard une minute après, sans attendre un envoi de formulaire.
  useEffect(() => {
    if (typeof window === 'undefined' || !localStorage.getItem('token')) return undefined
    const revalidateSession = () => fetchUser()
    const timer = window.setInterval(revalidateSession, 60000)
    window.addEventListener('focus', revalidateSession)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', revalidateSession)
    }
  }, [fetchUser])

  // Si un administrateur change le rôle d'un compte déjà connecté,
  // le profil est revalidé au focus / périodiquement : réaligner alors
  // automatiquement le tableau de bord avec le rôle réellement enregistré.
  useEffect(() => {
    if (loading || !user || !router.isReady) return
    const dashboardRoutes = {
      admin: '/admin/dashboard',
      commissariat: '/police/dashboard',
      police: '/police/dashboard',
      collaborateur: '/collaborator/dashboard',
      environnement: '/vert/espace',
      environnementaliste: '/vert/espace',
      coordinateur_vert: '/vert/espace',
      relais_vert: '/vert/espace',
      sante: '/sante/espace',
      responsable_sante: '/sante/espace',
      agent_sante: '/sante/espace',
      relais_sante: '/sante/espace',
      participante: '/voix-des-femmes/espace',
      representante: '/voix-des-femmes/espace',
      facilitatrice: '/voix-des-femmes/espace',
      moderatrice: '/voix-des-femmes/espace',
      point_focal_voix_femmes: '/voix-des-femmes/espace',
      responsable_national_voix_femmes: '/voix-des-femmes/espace',
      citoyen: '/citizen/dashboard',
    }
    const currentDashboard = ['/admin/dashboard', '/police/dashboard', '/collaborator/dashboard', '/vert/espace', '/sante/espace', '/voix-des-femmes/espace', '/citizen/dashboard'].includes(router.pathname) && !(normalizeRole(user.role) === 'admin' && router.pathname === '/sante/espace')
    const expectedDashboard = dashboardRoutes[normalizeRole(user.role)]
    if (currentDashboard && expectedDashboard && router.pathname !== expectedDashboard) {
      router.replace(expectedDashboard)
    }
  }, [user, loading, router.isReady, router.pathname])

  const login = useCallback(async (email, password) => {
    try {
      const response = await axios.post(`${API_URL}/api/auth/login`, { email, password })
      const { token, user: userData } = response.data
      localStorage.setItem('token', token)
      localStorage.setItem('signal-moi-auth-provider', 'password')
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`
      setUser(normalizeUser(userData))
      toast.success(`Bienvenue ${userData.prenom} !`)
      const role = normalizeRole(userData.role)
      const routes = { admin: '/admin/dashboard', commissariat: '/police/dashboard', police: '/police/dashboard', collaborateur: '/collaborator/dashboard', environnement: '/vert/espace', environnementaliste: '/vert/espace', coordinateur_vert: '/vert/espace', relais_vert: '/vert/espace', sante: '/sante/espace', responsable_sante: '/sante/espace', agent_sante: '/sante/espace', relais_sante: '/sante/espace', participante: '/voix-des-femmes/espace', representante: '/voix-des-femmes/espace', facilitatrice: '/voix-des-femmes/espace', moderatrice: '/voix-des-femmes/espace', point_focal_voix_femmes: '/voix-des-femmes/espace', responsable_national_voix_femmes: '/voix-des-femmes/espace', citoyen: '/citizen/dashboard' }
      // eslint-disable-next-line react-hooks/exhaustive-deps
      setTimeout(() => router.push(routes[role] || '/'), 100)
      return true
    } catch (error) {
      toast.error(error.response?.data?.error || 'Erreur de connexion')
      return false
    }
  }, [])

  const register = useCallback(async (userData) => {
    try {
      const response = await axios.post(`${API_URL}/api/auth/register`, userData)
      if (response.data?.verificationRequired) {
        toast.success(response.data.message || 'Consultez votre boîte e-mail pour vérifier votre adresse.')
        return 'verification-required'
      }
      const { token, user: userDataResponse } = response.data
      if (!token || !userDataResponse) throw new Error('Réponse d’inscription incomplète')
      localStorage.setItem('token', token)
      localStorage.setItem('signal-moi-auth-provider', 'password')
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`
      setUser(normalizeUser(userDataResponse))
      toast.success('Inscription réussie !')
      // eslint-disable-next-line react-hooks/exhaustive-deps
      const role = normalizeRole(userDataResponse.role)
      const routes = { admin: '/admin/dashboard', commissariat: '/police/dashboard', police: '/police/dashboard', collaborateur: '/collaborator/dashboard', environnement: '/vert/espace', environnementaliste: '/vert/espace', coordinateur_vert: '/vert/espace', relais_vert: '/vert/espace', sante: '/sante/espace', responsable_sante: '/sante/espace', agent_sante: '/sante/espace', relais_sante: '/sante/espace', citoyen: '/citizen/dashboard' }
      setTimeout(() => router.push(routes[role] || '/'), 100)
      return true
    } catch (error) {
      if (error.response?.data?.verificationRequired) {
        toast.info(error.response.data.message || 'Votre compte existe. Vous pouvez demander un nouveau lien de vérification.')
        return 'verification-email-retry'
      }
      const apiMessage = error.response?.data?.error || error.response?.data?.message
      toast.error(
        apiMessage ||
          (error.response
            ? 'Inscription impossible. Vérifiez les informations saisies et réessayez.'
            : 'Impossible de joindre le serveur. Vérifiez votre connexion puis réessayez.')
      )
      return false
    }
  }, [])

  const logout = useCallback(async () => {
    localStorage.removeItem('token')
    localStorage.removeItem('signal-moi-auth-provider')
    localStorage.removeItem('signal-moi-google-email')
    delete axios.defaults.headers.common['Authorization']
    setUser(null)
    toast.info('Deconnexion reussie')
    // eslint-disable-next-line react-hooks/exhaustive-deps
    setTimeout(() => router.push('/'), 100)
  }, [])

  const updateProfile = useCallback(async (profileData) => {
    try {
      const response = await axios.put(`${API_URL}/api/auth/profile`, profileData)
      const updatedUser = response.data.user
      setUser(normalizeUser(updatedUser))
      toast.success(response.data.message || 'Profil mis � jour avec succ�s')
      return true
    } catch (error) {
      toast.error(error.response?.data?.message || 'Erreur lors de la mise � jour')
      return false
    }
  }, [])

  const changePassword = useCallback(async (passwordData) => {
    try {
      const response = await axios.post(`${API_URL}/api/auth/change-password`, passwordData)
      toast.success(response.data.message || 'Mot de passe modifi� avec succ�s')
      return true
    } catch (error) {
      toast.error(error.response?.data?.message || 'Erreur lors du changement')
      return false
    }
  }, [])

  const value = useMemo(() => ({
    user,
    loading,
    login,
    register,
    logout,
    fetchUser,
    updateProfile,
    changePassword
  }), [user, loading])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
