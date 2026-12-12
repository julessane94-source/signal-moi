import React, { useEffect, useState } from 'react'
import { MapContainer, TileLayer, Marker, Popup, useMapEvents, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

// Fix Leaflet icons
if (typeof window !== 'undefined') {
  delete L.Icon.Default.prototype._getIconUrl
  L.Icon.Default.mergeOptions({
    iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
    iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
    shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png'
  })
}

function ClickableMarker({ lat, lng, setLat, setLng, onSelect }) {
  useMapEvents({
    click(e) {
      setLat(e.latlng.lat)
      setLng(e.latlng.lng)
      onSelect?.(e.latlng.lat, e.latlng.lng)
    }
  })
  if (lat == null || lng == null) return null
  return (
    <Marker position={[lat, lng]}>
      <Popup>Position sélectionnée</Popup>
    </Marker>
  )
}

// On mobile, keep vertical page scrolling available by default. Map dragging,
// pinch zoom and wheel zoom are enabled only after an explicit user action.
function MapGestureController({ enabled }) {
  const map = useMap()

  useEffect(() => {
    const controls = [
      map.dragging,
      map.touchZoom,
      map.scrollWheelZoom,
      map.doubleClickZoom,
      map.boxZoom,
      map.keyboard
    ]

    controls.forEach((control) => {
      if (!control) return
      if (enabled) control.enable()
      else control.disable()
    })

    const container = map.getContainer()
    container.style.touchAction = enabled ? 'none' : 'pan-y'

    return () => {
      controls.forEach((control) => control?.enable())
      container.style.touchAction = ''
    }
  }, [enabled, map])

  return null
}

export default function MapContent({ lat, lng, setLat, setLng, onSelect, zoom = 13 }) {
  const hasPoint = lat != null && lng != null
  const center = hasPoint ? [lat, lng] : [12.7086, -15.5569]
  const [mapGesturesEnabled, setMapGesturesEnabled] = useState(false)

  useEffect(() => {
    const isMobile = window.matchMedia('(max-width: 767px), (pointer: coarse)').matches
    setMapGesturesEnabled(!isMobile)
  }, [])

  return (
    <div className="relative w-full h-80 rounded overflow-hidden">
      <MapContainer
        center={center}
        zoom={zoom}
        scrollWheelZoom={false}
        touchZoom={false}
        dragging={false}
        style={{ height: '100%', width: '100%' }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapGestureController enabled={mapGesturesEnabled} />
        <ClickableMarker lat={lat} lng={lng} setLat={setLat} setLng={setLng} onSelect={onSelect} />
      </MapContainer>

      <button
        type="button"
        onClick={() => setMapGesturesEnabled((enabled) => !enabled)}
        aria-pressed={mapGesturesEnabled}
        className={`absolute right-3 top-3 z-[1000] rounded-xl border px-3 py-2 text-xs font-extrabold shadow-lg transition focus:outline-none focus:ring-4 focus:ring-blue-200 ${
          mapGesturesEnabled
            ? 'border-blue-700 bg-blue-700 text-white'
            : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
        }`}
      >
        {mapGesturesEnabled ? 'Déplacement activé' : 'Déplacer la carte'}
      </button>
      <p className="pointer-events-none absolute bottom-3 left-3 z-[1000] rounded-lg bg-white/95 px-3 py-2 text-xs font-semibold text-slate-700 shadow">
        {mapGesturesEnabled ? 'Touchez la carte pour choisir un lieu' : 'Faites défiler la page · Touchez pour choisir un lieu'}
      </p>
    </div>
  )
}
