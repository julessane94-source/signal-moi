import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { Alert } from 'react-native'
import { getMe, login as loginRequest, loginWithGoogle } from '../services/api'
import { clearSession, getOfflineSession, getSession, saveOfflineLogin, saveSession } from '../services/storage'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [token, setToken] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let mounted = true

    async function bootstrap() {
      try {
        const session = await getSession()
        if (!mounted) return

        // Afficher immédiatement l'espace local : le démarrage ne doit pas
        // dépendre du réveil du serveur ou de la qualité du réseau.
        setToken(session.token || null)
        setUser(session.user || null)
        setLoading(false)

        // Actualiser le profil en arrière-plan sans bloquer l'ouverture.
        if (session.token && session.user) {
          try {
            const fresh = await getMe()
            const nextUser = fresh.user || fresh
            if (!mounted) return
            setUser(nextUser)
            await saveSession(session.token, nextUser, session.provider)
          } catch (error) {
            const status = error?.response?.status
            if ((status === 401 || status === 403) && mounted) {
              await clearSession()
              if (!mounted) return
              setToken(null)
              setUser(null)
            }
            // En cas de réseau lent ou indisponible, garder la session locale.
          }
        }
      } catch (error) {
        if (mounted) {
          setToken(null)
          setUser(null)
          setLoading(false)
        }
      }
    }

    bootstrap()
    return () => {
      mounted = false
    }
  }, [])

  async function signIn(email, password) {
    try {
      const result = await loginRequest(email.trim(), password)
      const nextToken = result.token || result.accessToken
      const nextUser = result.user || result.data?.user

      if (!nextToken || !nextUser) {
        Alert.alert('Connexion impossible', 'Le serveur n a pas renvoye une session valide.')
        return false
      }

      await saveSession(nextToken, nextUser, 'password')
      await saveOfflineLogin(email, password)
      setToken(nextToken)
      setUser(nextUser)
      return true
    } catch (error) {
      if (error?.response) throw error
      const offlineSession = await getOfflineSession(email, password)
      if (!offlineSession) throw error
      setToken(offlineSession.token)
      setUser(offlineSession.user)
      Alert.alert('Mode hors connexion', 'Vous êtes connecté avec la dernière session validée sur ce téléphone. Les données seront synchronisées dès le retour du réseau.')
      return true
    }
  }

  async function signInWithGoogle(idToken, acceptedTermsVersion) {
    const result = await loginWithGoogle(idToken, acceptedTermsVersion)
    const nextToken = result.token || result.accessToken
    const nextUser = result.user || result.data?.user

    if (!nextToken || !nextUser) {
      Alert.alert('Connexion Google impossible', 'Le serveur n a pas renvoye une session valide.')
      return false
    }

    await saveSession(nextToken, nextUser, 'google')
    setToken(nextToken)
    setUser(nextUser)
    return true
  }

  async function signOut() {
    await clearSession()
    setToken(null)
    setUser(null)
  }

  async function updateCurrentUser(profile) {
    const nextUser = { ...user, ...profile }
    await saveSession(token, nextUser)
    setUser(nextUser)
  }

  const value = useMemo(
    () => ({
      loading,
      token,
      user,
      isAuthenticated: Boolean(token),
      signIn,
      signInWithGoogle,
      updateCurrentUser,
      signOut
    }),
    [loading, token, user]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider')
  }
  return context
}
