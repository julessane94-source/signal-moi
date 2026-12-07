import { MapContainer, TileLayer, CircleMarker, Popup, useMap } from 'react-leaflet'
import { useEffect } from 'react'
import Link from 'next/link'

function FitSignalements({ items }) {
  const map = useMap()
  useEffect(() => {
    const points = items
      .filter(item => Number.isFinite(Number(item.latitude)) && Number.isFinite(Number(item.longitude)))
      .map(item => [Number(item.latitude), Number(item.longitude)])
    if (points.length === 1) map.setView(points[0], 14)
    else if (points.length > 1) map.fitBounds(points, { padding: [28, 28], maxZoom: 13 })
  }, [items, map])
  return null
}

const statusColor = status => {
  if (['traite', 'ferme', 'fermé', 'closed'].includes(String(status || '').toLowerCase())) return '#16a34a'
  if (['en_cours', 'transfere', 'sur_place'].includes(String(status || '').toLowerCase())) return '#d97706'
  return '#2563eb'
}

export default function SignalementsMap({ items = [] }) {
  const located = items.filter(item => Number.isFinite(Number(item.latitude)) && Number.isFinite(Number(item.longitude)))
  return (
    <div className="h-[420px] w-full overflow-hidden rounded-2xl border border-slate-200 shadow-sm">
      <MapContainer center={[14.2, -14.5]} zoom={7} scrollWheelZoom={false} style={{ height: '100%', width: '100%' }}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitSignalements items={located} />
        {located.map(item => (
          <CircleMarker
            key={item.id}
            center={[Number(item.latitude), Number(item.longitude)]}
            radius={8}
            pathOptions={{ color: statusColor(item.statut), fillColor: statusColor(item.statut), fillOpacity: 0.78, weight: 2 }}
          >
            <Popup>
              <div className="min-w-[180px]">
                <strong>{item.titre || 'Signalement citoyen'}</strong>
                <p className="my-1 text-sm">{item.localisation || 'Localisation non précisée'}</p>
                <p className="text-xs">Statut : {item.statut || 'nouveau'}</p>
                <Link className="mt-2 inline-block font-semibold text-emerald-700 underline" href={`/citizen/signalement/${item.id}`}>Consulter le dossier</Link>
              </div>
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
      <div className="flex flex-wrap gap-4 border-t border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
        <span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-blue-600" /> Nouveau</span>
        <span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-amber-600" /> En cours</span>
        <span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-green-600" /> Traité</span>
        <span className="ml-auto">{located.length} point(s) géolocalisé(s) sur {items.length}</span>
      </div>
    </div>
  )
}
