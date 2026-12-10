/**
 * Localisation ponctuelle et respectueuse de la vie privée.
 * Essaie d'abord le GPS précis, puis une position réseau moins précise.
 * Aucun suivi continu ni envoi de coordonnées au serveur n'est déclenché ici.
 */
export function getSmartPosition(options = {}) {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return Promise.reject(new Error('La géolocalisation n’est pas disponible sur cet appareil.'))
  }

  const { highAccuracyTimeout = 12000, fallbackTimeout = 20000, maximumAge = 120000 } = options

  const locate = (settings) => new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, settings)
  })

  return locate({ enableHighAccuracy: true, timeout: highAccuracyTimeout, maximumAge: 0 })
    .catch((firstError) => {
      if (firstError?.code === 1) throw firstError
      return locate({ enableHighAccuracy: false, timeout: fallbackTimeout, maximumAge })
    })
}

export function formatLocationAccuracy(accuracy) {
  if (!Number.isFinite(accuracy)) return 'Précision GPS inconnue'
  if (accuracy <= 30) return 'Position très précise (±' + Math.round(accuracy) + ' m)'
  if (accuracy <= 150) return 'Position précise (±' + Math.round(accuracy) + ' m)'
  if (accuracy <= 1000) return 'Position approximative (±' + Math.round(accuracy) + ' m)'
  return 'Position peu précise (±' + (accuracy / 1000).toFixed(1) + ' km)'
}
