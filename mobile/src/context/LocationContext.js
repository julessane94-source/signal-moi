import React, { createContext, useCallback, useContext, useMemo, useState } from 'react'
import * as Location from 'expo-location'

const LocationContext = createContext(null)

export function LocationProvider({ children }) {
  const [position, setPosition] = useState(null)
  const [address, setAddress] = useState(null)
  const [permission, setPermission] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  // La localisation n'est jamais demandée silencieusement au démarrage.
  // Elle est déclenchée uniquement par une action explicite de l'utilisateur.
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

      const current = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
        mayShowUserSettingsDialog: true
      })
      const coords = current.coords
      setPosition(coords)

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
      setError(locationError?.message || 'Position GPS indisponible. Réessayez dans un endroit dégagé.')
      return null
    } finally {
      setLoading(false)
    }
  }, [loading, position])

  const value = useMemo(
    () => ({ position, address, permission, loading, error, requestCurrentLocation }),
    [position, address, permission, loading, error, requestCurrentLocation]
  )

  return <LocationContext.Provider value={value}>{children}</LocationContext.Provider>
}

export function useLocation() {
  const context = useContext(LocationContext)
  if (!context) throw new Error('useLocation must be used inside LocationProvider')
  return context
}
