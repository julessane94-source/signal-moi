import { useEffect } from 'react'
import { MapContainer, TileLayer, CircleMarker, Popup, useMap } from 'react-leaflet'

function FitPoints({ alerts }) {
  const map = useMap()
  useEffect(() => {
    if (alerts.length > 0) {
      const points = alerts.map((item) => [Number(item.latitude), Number(item.longitude)])
      if (points.length > 1) map.fitBounds(points, { padding: [28, 28], maxZoom: 13 })
      else map.setView(points[0], 13)
    }
  }, [alerts, map])
  return null
}

export default function AlertsMap({ alerts = [] }) {
  return (
    <MapContainer center={[12.708, -15.556]} zoom={9} scrollWheelZoom className="h-[440px] w-full rounded-2xl">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <FitPoints alerts={alerts} />
      {alerts.map((item) => (
        <CircleMarker key={item.id} center={[Number(item.latitude), Number(item.longitude)]}
          radius={8} pathOptions={{ color: item.status === 'resolu' ? '#15803d' : '#b45309', fillOpacity: 0.78 }}>
          <Popup>
            <strong>{item.title}</strong><br />
            {item.commune} · {item.locality || 'Localité non précisée'}<br />
            {item.category} · {item.status}
          </Popup>
        </CircleMarker>
      ))}
    </MapContainer>
  )
}
