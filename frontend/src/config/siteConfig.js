import { API_BASE } from './api'

// Un seul appel de configuration partagé par l'accueil, le menu et le pied de page.
// Cela évite de réveiller et solliciter trois fois le serveur au premier accès.
let siteConfigPromise

export const fetchSiteConfig = () => {
  if (!siteConfigPromise) {
    siteConfigPromise = fetch(`${API_BASE}/api/auth/site-config`)
      .then((response) => {
        if (!response.ok) throw new Error(`Configuration indisponible (${response.status})`)
        return response.json()
      })
      .catch((error) => {
        // Autoriser une nouvelle tentative après une erreur réseau ou un réveil Render.
        siteConfigPromise = null
        throw error
      })
  }

  return siteConfigPromise
}
