import { useCallback, useEffect, useMemo, useState } from 'react'
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet'

const RADIUS_METERS = 10000
const OVERPASS_URLS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter'
]
const FILTERS = [
  ['all', 'Tout voir'],
  ['hospital', 'Hôpitaux'],
  ['centre', 'Centres et postes'],
  ['clinic', 'Cliniques'],
  ['pharmacy', 'Pharmacies'],
  ['doctor', 'Cabinets médicaux'],
  ['district', 'Districts sanitaires']
]

function classify(tags = {}) {
  const value = [tags.amenity, tags.healthcare, tags.healthcare_facility].filter(Boolean).join(' ')
  if (/administrative/i.test(value) || tags.office === 'healthcare' || /district.*(sant|health)|health.*district/i.test(tags.name || '')) return 'district'
  if (/pharmacy/i.test(value)) return 'pharmacy'
  if (/hospital/i.test(value)) return 'hospital'
  if (/clinic/i.test(value)) return 'clinic'
  if (/health.?post|centre|center/i.test(value)) return 'centre'
  if (/doctor|doctors/i.test(value)) return 'doctor'
  return 'centre'
}
function label(type) {
  return ({ hospital: 'Hôpital', centre: 'Centre / poste de santé', clinic: 'Clinique', pharmacy: 'Pharmacie', doctor: 'Cabinet médical', district: 'District sanitaire' })[type] || 'Structure de santé'
}
function distanceKm(a, b) {
  const rad = n => n * Math.PI / 180
  const dLat = rad(b[0] - a[0]), dLon = rad(b[1] - a[1])
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
}
function MapViewport({ center, zoom }) {
  const map = useMap()
  useEffect(() => { map.setView(center, zoom) }, [center, zoom, map])
  return null
}
function coordinates(element) {
  if (element.type === 'node') return [element.lat, element.lon]
  if (element.center) return [element.center.lat, element.center.lon]
  return null
}
export default function HealthNearbyMap() {
  const [position, setPosition] = useState(null)
  const [items, setItems] = useState([])
  const [filter, setFilter] = useState('all')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [permissionMessage, setPermissionMessage] = useState('Activez votre position pour trouver les structures de santé autour de vous.')
  const visible = useMemo(() => items.filter(item => filter === 'all' || item.category === filter), [items, filter])
  const searchNearby = useCallback(() => {
    if (!navigator.geolocation) { setError('La géolocalisation n’est pas disponible sur cet appareil.'); return }
    setLoading(true); setError(''); setPermissionMessage('Localisation en cours…')
    navigator.geolocation.getCurrentPosition(async result => {
      const point = [result.coords.latitude, result.coords.longitude]
      setPosition(point)
      const around = (key, values) => values.map(value => `node["${key}"="${value}"](around:${RADIUS_METERS},${point[0]},${point[1]});way["${key}"="${value}"](around:${RADIUS_METERS},${point[0]},${point[1]});relation["${key}"="${value}"](around:${RADIUS_METERS},${point[0]},${point[1]});`).join('')
      const query = `[out:json][timeout:25];(${around('amenity', ['hospital','clinic','doctors','pharmacy','health_post'])}${around('healthcare', ['hospital','clinic','centre','center','health_post','doctor','pharmacy','administrative'])}node[\"office\"=\"healthcare\"](around:${RADIUS_METERS},${point[0]},${point[1]});way[\"office\"=\"healthcare\"](around:${RADIUS_METERS},${point[0]},${point[1]});node[\"name\"~\"district.*(sant|health)|health.*district\",i](around:${RADIUS_METERS},${point[0]},${point[1]});way[\"name\"~\"district.*(sant|health)|health.*district\",i](around:${RADIUS_METERS},${point[0]},${point[1]}););out center tags;`
      let lastError
      for (const endpoint of OVERPASS_URLS) {
        try {
          const response = await fetch(endpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
              'Accept': 'application/json'
            },
            body: 'data=' + encodeURIComponent(query)
          })
          const responseText = await response.text()
          if (!response.ok) {
            throw new Error('Le service cartographique a répondu avec le statut ' + response.status + '.')
          }
          // Certains relais Overpass renvoient une page HTML/XML (limitation, proxy ou erreur)
          // même lorsque la requête demande du JSON. Ne jamais tenter de parser cette réponse.
          const contentType = response.headers.get('content-type') || ''
          const trimmedResponse = responseText.trim()
          if (!trimmedResponse || trimmedResponse.startsWith('<') || /html|xml/i.test(contentType)) {
            throw new Error('Le serveur cartographique a renvoyé une réponse HTML/XML au lieu des données JSON.')
          }
          let data
          try {
            data = JSON.parse(responseText)
          } catch {
            throw new Error('La réponse du serveur cartographique est illisible.')
          }
          if (!data || !Array.isArray(data.elements)) {
            throw new Error('Le format des données cartographiques est inattendu.')
          }
          const found = data.elements.map(element => {
            const coords = coordinates(element)
            if (!coords || !Number.isFinite(coords[0]) || !Number.isFinite(coords[1])) return null
            const category = classify(element.tags)
            return { id: element.type + '-' + element.id, name: element.tags?.name || element.tags?.['name:fr'] || label(category) + ' sans nom renseigné', category, coords, distance: distanceKm(point, coords), address: [element.tags?.['addr:street'], element.tags?.['addr:city'] || element.tags?.['addr:suburb']].filter(Boolean).join(', '), phone: element.tags?.phone || element.tags?.['contact:phone'] }
          }).filter(Boolean).sort((a, b) => a.distance - b.distance)
          setItems(found); setLoading(false)
          setPermissionMessage(found.length ? found.length + ' structure(s) trouvée(s) dans un rayon de 10 km.' : 'Aucune structure cartographiée dans un rayon de 10 km.')
          return
        } catch (e) { lastError = e }
      }
      setError('La recherche des structures a échoué sur les services cartographiques disponibles. ' + (lastError?.message || 'Réessayez dans quelques instants.'))
      setLoading(false)
    }, e => {
      setLoading(false)
      setError(e.code === 1 ? 'Autorisez la localisation dans les réglages de votre navigateur pour afficher les structures proches.' : 'Votre position n’a pas pu être déterminée. Réessayez.')
    }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 })
  }, [])
  const mapCenter = position || [14.5, -14.5]
  return <section className="overflow-hidden rounded-3xl border border-teal-100 bg-white shadow-lg">
    <div className="flex flex-col gap-3 bg-gradient-to-r from-teal-950 to-emerald-800 p-5 text-white sm:flex-row sm:items-center sm:justify-between sm:p-6">
      <div><p className="text-xs font-extrabold uppercase tracking-[.16em] text-teal-200">Carte sanitaire interactive</p><h3 className="mt-1 text-xl font-black">Les structures autour de moi</h3><p className="mt-1 text-sm text-teal-50">Données cartographiques OpenStreetMap · rayon de 10 km</p></div>
      <button type="button" onClick={searchNearby} disabled={loading} className="rounded-xl bg-white px-5 py-3 text-sm font-extrabold text-teal-950 shadow transition hover:bg-teal-50 disabled:opacity-60">{loading ? 'Recherche…' : '◎ Autour de moi'}</button>
    </div>
    <div className="p-4 sm:p-5">
      <p className="mb-3 text-sm text-slate-600" role="status">{permissionMessage}</p>
      <div className="mb-4 flex flex-wrap gap-2">{FILTERS.map(([value, text]) => <button key={value} type="button" onClick={() => setFilter(value)} className={`rounded-full border px-3 py-2 text-xs font-bold transition ${filter === value ? 'border-teal-800 bg-teal-800 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-teal-300'}`}>{text}</button>)}</div>
      <div className="h-[380px] w-full overflow-hidden rounded-2xl border border-slate-200">
        <MapContainer center={mapCenter} zoom={position ? 13 : 6} scrollWheelZoom={true} className="h-full w-full">
          <MapViewport center={mapCenter} zoom={position ? 13 : 6}/>
          <TileLayer attribution="&copy; OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"/>
          {visible.map(item => <Marker key={item.id} position={item.coords}><Popup><div className="min-w-[180px]"><strong>{item.name}</strong><br/><span>{label(item.category)}</span><br/><span>{item.distance.toFixed(1)} km</span>{item.address && <><br/><span>{item.address}</span></>}{item.phone && <><br/><a href={'tel:' + item.phone}>{item.phone}</a></>}</div></Popup></Marker>)}
        </MapContainer>
      </div>
      {error && <p role="alert" className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{error}</p>}
      {position && <div className="mt-4"><p className="text-sm font-bold text-slate-800">{visible.length} résultat(s) affiché(s)</p>{visible.length > 0 && <ul className="mt-2 divide-y divide-slate-100">{visible.slice(0, 8).map(item => <li key={item.id} className="flex items-start justify-between gap-3 py-3"><div><p className="font-bold text-slate-900">{item.name}</p><p className="text-xs text-slate-500">{label(item.category)}{item.address ? ' · ' + item.address : ''}</p></div><span className="whitespace-nowrap text-sm font-extrabold text-teal-800">{item.distance.toFixed(1)} km</span></li>)}</ul>}</div>}
      <p className="mt-3 text-xs leading-5 text-slate-500">Les résultats dépendent des informations cartographiées par OpenStreetMap et peuvent être incomplets. Les districts sanitaires et établissements non répertoriés devront être ajoutés et validés dans l’annuaire Signal-Moi Santé. Vérifiez les horaires et contacts avant de vous déplacer.</p>
    </div>
  </section>
}
