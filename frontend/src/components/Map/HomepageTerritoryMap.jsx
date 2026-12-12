import { useEffect, useMemo, useState } from 'react'
import { MapContainer, TileLayer, CircleMarker, Popup, useMap } from 'react-leaflet'
import { API_BASE } from '../../config/api'

const SEDHIOU = [12.705, -15.556]

const COLORS = {
  closed: '#16a34a',
  progress: '#d97706',
  new: '#2563eb'
}

const getStatusColor = (status) => {
  const value = String(status || 'nouveau').toLowerCase()
  if (['traite', 'ferme', 'fermé', 'closed', 'intervention_terminee'].includes(value)) return COLORS.closed
  if (['en_cours', 'transfere', 'sur_place'].includes(value)) return COLORS.progress
  return COLORS.new
}

const roundCoordinate = (value) => Math.round(Number(value) * 1000) / 1000

function FitPublicPoints({ points }) {
  const map = useMap()
  useEffect(() => {
    if (points.length === 1) {
      map.setView(points[0].position, 13)
    } else if (points.length > 1) {
      map.fitBounds(points.map(point => point.position), { padding: [28, 28], maxZoom: 13 })
    } else {
      map.setView(SEDHIOU, 11)
    }
  }, [map, points])
  return null
}

export default function HomepageTerritoryMap() {
  const [reports, setReports] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const response = await fetch(`${API_BASE}/api/signalements/public?limit=200`)
        if (!response.ok) throw new Error('Les signalements ne sont pas disponibles pour le moment.')
        const payload = await response.json()
        if (!active) return
        setReports(Array.isArray(payload) ? payload : Array.isArray(payload?.signalements) ? payload.signalements : [])
        setError('')
      } catch (err) {
        if (active) setError(err.message || 'Impossible de charger les données cartographiques.')
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    const timer = setInterval(load, 15000)
    return () => { active = false; clearInterval(timer) }
  }, [])

  const points = useMemo(() => reports
    .filter(report => {
      const lat = Number(report.latitude)
      const lng = Number(report.longitude)
      return report.latitude !== null && report.latitude !== undefined &&
        report.longitude !== null && report.longitude !== undefined &&
        Number.isFinite(lat) && Number.isFinite(lng) &&
        lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180
    })
    .map(report => ({
      id: report.id,
      type: report.type || 'autre',
      status: report.statut || 'nouveau',
      createdAt: report.createdAt,
      // Approximation à environ 100 m pour éviter d'exposer une adresse privée.
      position: [roundCoordinate(report.latitude), roundCoordinate(report.longitude)]
    })), [reports])

  const statusLabel = status => ({
    nouveau: 'Nouveau',
    en_cours: 'En cours',
    transfere: 'Transmis',
    sur_place: 'Intervention sur place',
    traite: 'Traité',
    ferme: 'Clôturé',
    fermé: 'Clôturé',
    closed: 'Clôturé',
    intervention_terminee: 'Intervention terminée'
  }[String(status || '').toLowerCase()] || 'En suivi')

  const typeLabel = type => ({
    violence: 'Violence',
    vol: 'Vol',
    probleme_eclairage: 'Éclairage public',
    nid_de_poule: 'Voirie',
    incendie: 'Incendie',
    accident: 'Accident',
    inondation: 'Inondation',
    autre: 'Autre préoccupation'
  }[String(type || '').toLowerCase()] || 'Autre préoccupation')

  return (
    <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
      <div className="relative h-[340px] w-full sm:h-[440px]">
        <MapContainer center={SEDHIOU} zoom={11} scrollWheelZoom={false} className="h-full w-full">
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <FitPublicPoints points={points} />
          {points.map(point => {
            const color = getStatusColor(point.status)
            return (
              <CircleMarker
                key={point.id}
                center={point.position}
                radius={8}
                pathOptions={{ color, fillColor: color, fillOpacity: 0.82, weight: 2 }}
              >
                <Popup>
                  <div className="min-w-[150px]">
                    <strong>{typeLabel(point.type)}</strong>
                    <p className="my-1 text-sm">État : {statusLabel(point.status)}</p>
                    <p className="text-xs text-slate-500">Position approximée pour protéger la vie privée.</p>
                    {point.createdAt && <p className="mt-1 text-xs">{new Date(point.createdAt).toLocaleDateString('fr-FR')}</p>}
                  </div>
                </Popup>
              </CircleMarker>
            )
          })}
        </MapContainer>
        <div className="absolute left-3 top-3 z-[500] rounded-xl border border-white/70 bg-white/95 px-3 py-2 text-xs font-semibold text-slate-700 shadow">
          {loading ? 'Chargement des signalements…' : `${points.length} point(s) géolocalisé(s)`}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
        <span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-blue-600" /> Nouveau</span>
        <span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-amber-600" /> En cours</span>
        <span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-green-600" /> Traité</span>
        <span className="ml-auto">{reports.length} signalement(s) public(s)</span>
      </div>
      {error && <p role="status" className="border-t border-amber-100 bg-amber-50 px-4 py-2 text-xs text-amber-800">{error}</p>}
      {!error && !loading && points.length === 0 && <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-500">Aucun signalement public géolocalisé pour le moment. La carte reste centrée sur Sédhiou.</p>}
    </div>
  )
}
