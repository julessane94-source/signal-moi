import React, { createContext, useCallback, useContext, useMemo, useState } from 'react'
import * as Location from 'expo-location'

const LocationContext = createContext(null)
const MAX_CACHED_AGE_MS = 10 * 60 * 1000

export function LocationProvider({ children }) {
  const [position, setPosition] = useState(null)
  const [address, setAddress] = useState(null)
  const [permission, setPermission] = useState(null)
  const [accuracy, setAccuracy] = useState(null)
  const [capturedAt, setCapturedAt] = useState(null)
  const [source, setSource] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  // La position n'est demandée qu'après une action explicite de l'utilisateur.
  // Aucun suivi en arrière-plan n'est activé.
  const requestCurrentLocation = useCallback(async () => {
    if (loading) return position
    setLoading(true)
    setError(null)
    try {
      const currentPermission = await Location.requestForegroundPermissionsAsync()
      setPermission(currentPermission.status)
      if (currentPermission.status !== 'granted') {
        setError('La localisation n’est pas autorisée sur cet appareil.')
        return null
      }

      let current
      let positionSource = 'GPS précis'
      try {
        current = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
          mayShowUserSettingsDialog: true
        })
      } catch (preciseError) {
        // Repli sur une localisation réseau lorsque le GPS précis échoue.
        try {
          current = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
            mayShowUserSettingsDialog: true
          })
          positionSource = 'Position réseau / GPS assisté'
        } catch (fallbackError) {
          const cached = await Location.getLastKnownPositionAsync({
            maxAge: MAX_CACHED_AGE_MS,
            requiredAccuracy: 1500
          }).catch(() => null)
          if (!cached) throw fallbackError || preciseError
          current = cached
          positionSource = 'Dernière position connue'
        }
      }

      const coords = current.coords
      setPosition(coords)
      setAccuracy(Number.isFinite(coords.accuracy) ? coords.accuracy : null)
      setCapturedAt(current.timestamp || Date.now())
      setSource(positionSource)

      try {
        const places = await Location.reverseGeocodeAsync({
          latitude: coords.latitude,
          longitude: coords.longitude
        })
        setAddress(places?.[0] || null)
      } catch {
        setAddress(null)
      }

      return coords
    } catch (locationError) {
      setError(locationError?.message || 'Position indisponible. Vérifiez le GPS ou réessayez dans un endroit dégagé.')
      return null
    } finally {
      setLoading(false)
    }
  }, [loading, position])

  const value = useMemo(
    () => ({ position, address, permission, accuracy, capturedAt, source, loading, error, requestCurrentLocation }),
    [position, address, permission, accuracy, capturedAt, source, loading, error, requestCurrentLocation]
  )

  return <LocationContext.Provider value={value}>{children}</LocationContext.Provider>
}

export function useLocation() {
  const context = useContext(LocationContext)
  if (!context) throw new Error('useLocation must be used inside LocationProvider')
  return context
}
