import { useCallback, useEffect, useMemo, useState } from 'react'
import { MapContainer, TileLayer, Marker, Popup, CircleMarker, useMap } from 'react-leaflet'
import API_BASE from '../../config/api'
import { getSmartPosition, formatLocationAccuracy } from '../../utils/smartGeolocation'

const RADIUS_METERS = 10000
const OVERPASS_URLS = [
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass-api.de/api/interpreter'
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
  const value = [tags.amenity, tags.healthcare, tags.healthcare_facility, tags.healthcare_speciality].filter(Boolean).join(' ').toLowerCase()
  const name = [tags.name, tags['name:fr'], tags.operator].filter(Boolean).join(' ')
  if (/administrative|district/.test(value) || tags.office === 'healthcare' || /district.*(sant|health)|health.*district/i.test(name)) return 'district'
  if (/pharmacy/.test(value)) return 'pharmacy'
  if (/hospital/.test(value)) return 'hospital'
  if (/clinic|health_centre|health_center|birthing_centre|medical_centre|medical_center/.test(value)) return 'clinic'
  if (/health.?post|dispensary|community_health|health_post|community_centre|community_center|centre|center/.test(value)) return 'centre'
  if (/doctor|doctors|midwife|nurse|medical_practice/.test(value)) return 'doctor'
  if (/health|sant|medical|m[eé]dical|pharm/i.test(name)) return 'centre'
  return null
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
  if (element.type === 'node' && Number.isFinite(element.lat) && Number.isFinite(element.lon)) return [element.lat, element.lon]
  if (element.center && Number.isFinite(element.center.lat) && Number.isFinite(element.center.lon)) return [element.center.lat, element.center.lon]
  return null
}
function mapsDirections(coords) {
  return 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(coords[0] + ',' + coords[1])
}
function makeQuery(point) {
  const around = `(around:${RADIUS_METERS},${point[0]},${point[1]})`
  // Recherche par catégories normalisées + bureaux sanitaires + districts nommés.
  // nwr couvre les nœuds, chemins et relations pour ne pas manquer les bâtiments/aires.
  return `[out:json][timeout:45];
(
  nwr["amenity"~"^(hospital|clinic|doctors|pharmacy|social_facility)$"]${around};
  nwr["healthcare"]${around};
  nwr["healthcare_facility"]${around};
  nwr["office"="healthcare"]${around};
  nwr["name"~"hospital|h[oô]pital|centre de sant[eé]|poste de sant[eé]|case de sant[eé]|pharmacie|pharmacy|clinique|clinic|district sanitaire|medical center|health centre",i]${around};
);
out center tags;`
}
export default function HealthNearbyMap() {
  const [position, setPosition] = useState(null)
  const [locationAccuracy, setLocationAccuracy] = useState(null)
  const [items, setItems] = useState([])
  const [filter, setFilter] = useState('all')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [permissionMessage, setPermissionMessage] = useState('Activez votre position pour trouver les structures de santé autour de vous.')
  const visible = useMemo(() => items.filter(item => filter === 'all' || item.category === filter), [items, filter])
  const searchNearby = useCallback(() => {
    if (!navigator.geolocation) { setError('La géolocalisation n’est pas disponible sur cet appareil.'); return }
    setLoading(true)
    setError('')
    setPermissionMessage('Localisation GPS en cours…')
    getSmartPosition().then(async result => {
      const point = [result.coords.latitude, result.coords.longitude]
      setPosition(point)
      setLocationAccuracy(result.coords.accuracy)
      const query = makeQuery(point)
      const unique = new Map()
      let directoryCount = 0
      let directoryError = false
      try {
        const apiRoot = API_BASE.replace(/\/api\/?$/, '')
        const directoryResponse = await fetch(`${apiRoot}/api/health/facilities?limit=200`, { headers: { Accept: 'application/json' } })
        if (!directoryResponse.ok) throw new Error('Annuaire Signal-Moi indisponible (HTTP ' + directoryResponse.status + ').')
        const directoryData = await directoryResponse.json()
        ;(Array.isArray(directoryData.facilities) ? directoryData.facilities : []).forEach(facility => {
          const lat = Number(facility.latitude), lon = Number(facility.longitude)
          if (!Number.isFinite(lat) || !Number.isFinite(lon)) return
          const coords = [lat, lon]
          const distance = distanceKm(point, coords)
          if (distance > RADIUS_METERS / 1000) return
          const category = ({ hopital: 'hospital', centre_sante: 'clinic', poste_sante: 'centre', case_sante: 'centre', pharmacie: 'pharmacy' })[facility.facility_type] || 'centre'
          const id = 'signal-moi-' + facility.id
          unique.set(id, { id, name: facility.name, category, coords, distance, address: [facility.address, facility.locality, facility.commune].filter(Boolean).join(', '), phone: facility.phone || '', source: 'Annuaire Signal-Moi' })
          directoryCount++
        })
      } catch (e) { directoryError = true }
      // Afficher immédiatement les structures validées de l'annuaire, sans attendre Overpass.
      const directoryResults = Array.from(unique.values()).sort((a, b) => a.distance - b.distance)
      setItems(directoryResults)
      setLoading(false)
      setPermissionMessage(directoryResults.length
        ? directoryResults.length + ' structure(s) Signal-Moi affichée(s). Recherche cartographique complémentaire en cours…'
        : 'Recherche des structures proches en cours…')
      if (directoryError) setError('Annuaire Signal-Moi temporairement indisponible ; recherche cartographique en cours.')
      let lastError
      for (const endpoint of OVERPASS_URLS) {
        try {
          const controller = new AbortController()
          const timeoutId = setTimeout(() => controller.abort(), 12000)
          let response
          try {
            response = await fetch(endpoint, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                'Accept': 'application/json'
              },
              body: 'data=' + encodeURIComponent(query),
              signal: controller.signal
            })
          } finally {
            clearTimeout(timeoutId)
          }
          const responseText = await response.text()
          if (!response.ok) {
            const detail = response.status === 429 || response.status === 503
              ? 'Le serveur est temporairement saturé (HTTP ' + response.status + ').'
              : 'Service cartographique indisponible (HTTP ' + response.status + ').'
            throw new Error(detail)
          }
          const contentType = response.headers.get('content-type') || ''
          const trimmedResponse = responseText.trim()
          if (!trimmedResponse || trimmedResponse.startsWith('<') || /text\/html|application\/xml|text\/xml/i.test(contentType)) {
            throw new Error('Le serveur a renvoyé une page HTML/XML au lieu des données JSON.')
          }
          let data
          try { data = JSON.parse(responseText) } catch { throw new Error('La réponse du serveur cartographique n’est pas un JSON valide.') }
          if (!data || !Array.isArray(data.elements)) throw new Error('Le format des données cartographiques est inattendu.');

          data.elements.forEach(element => {
            const coords = coordinates(element)
            if (!coords) return
            const category = classify(element.tags)
            if (!category) return
            const id = element.type + '-' + element.id
            if (unique.has(id)) return
            const tags = element.tags || {}
            unique.set(id, {
              id,
              name: tags.name || tags['name:fr'] || label(category) + ' (nom non renseigné)',
              category,
              coords,
              distance: distanceKm(point, coords),
              address: [tags['addr:street'], tags['addr:suburb'] || tags['addr:city']].filter(Boolean).join(', '),
              phone: tags.phone || tags['contact:phone'] || '',
              source: 'OpenStreetMap'
            })
          })
          const found = Array.from(unique.values()).sort((a, b) => a.distance - b.distance)
          setItems(found)
          setLoading(false)
          setPermissionMessage(found.length
            ? found.length + ' structure(s) trouvée(s) dans un rayon de 10 km (' + directoryCount + ' dans l’annuaire Signal-Moi). Distances calculées depuis votre position GPS.'
            : 'Aucune structure géolocalisée trouvée dans un rayon de 10 km. Cela ne signifie pas qu’il n’en existe pas. Demandez aux équipes Santé de compléter l’annuaire.')
          if (directoryError) setError('L’annuaire Signal-Moi n’a pas pu être interrogé ; résultats OpenStreetMap uniquement.')
          return
        } catch (e) { lastError = e }
      }
      const found = Array.from(unique.values()).sort((a, b) => a.distance - b.distance)
      setItems(found)
      if (found.length) {
        setPermissionMessage(found.length + ' structure(s) Signal-Moi trouvée(s) dans un rayon de 10 km. OpenStreetMap est temporairement indisponible.')
        setError(directoryError ? 'Les services cartographiques et l’annuaire ont rencontré une difficulté.' : 'OpenStreetMap est temporairement indisponible ; les résultats de l’annuaire restent affichés.')
      } else {
        setError('Les services cartographiques publics sont momentanément indisponibles. ' + (lastError?.message || 'Réessayez dans quelques instants.'))
        setPermissionMessage('La position GPS est connue, mais aucune structure géolocalisée n’a pu être chargée.')
      }
      setLoading(false)
    }).catch(e => {
      setLoading(false)
      setError(e.code === 1
        ? 'Autorisez la localisation dans les réglages de votre navigateur pour afficher les structures proches.'
        : (e.message || 'Votre position n’a pas pu être déterminée. Vérifiez le GPS et réessayez.'))
      setPermissionMessage('La carte attend votre autorisation de localisation.')
    })
  }, [])
  const mapCenter = position || [14.5, -14.5]
  return <section className="overflow-hidden rounded-3xl border border-teal-100 bg-white shadow-lg">
    <div className="flex flex-col gap-3 bg-gradient-to-r from-teal-950 to-emerald-800 p-5 text-white sm:flex-row sm:items-center sm:justify-between sm:p-6">
      <div><p className="text-xs font-extrabold uppercase tracking-[.16em] text-teal-200">Carte sanitaire interactive</p><h3 className="mt-1 text-xl font-black">Les structures autour de moi</h3><p className="mt-1 text-sm text-teal-50">Recherche élargie OpenStreetMap · rayon de 10 km</p></div>
      <button type="button" onClick={searchNearby} disabled={loading} className="rounded-xl bg-white px-5 py-3 text-sm font-extrabold text-teal-950 shadow transition hover:bg-teal-50 disabled:opacity-60">{loading ? 'Recherche…' : '◎ Autour de moi'}</button>
    </div>
    <div className="p-4 sm:p-5">
      <p className="mb-1 text-sm text-slate-600" role="status">{permissionMessage}</p>{position && <p className="mb-3 text-xs font-semibold text-teal-800">{formatLocationAccuracy(locationAccuracy)} · position utilisée uniquement pour cette recherche</p>}
      <div className="mb-4 flex flex-wrap gap-2">{FILTERS.map(([value, text]) => <button key={value} type="button" onClick={() => setFilter(value)} className={`rounded-full border px-3 py-2 text-xs font-bold transition ${filter === value ? 'border-teal-800 bg-teal-800 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-teal-300'}`}>{text}</button>)}</div>
      <div className="h-[380px] w-full overflow-hidden rounded-2xl border border-slate-200">
        <MapContainer center={mapCenter} zoom={position ? 14 : 6} scrollWheelZoom={true} className="h-full w-full">
          <MapViewport center={mapCenter} zoom={position ? 14 : 6}/>
          <TileLayer attribution="&copy; OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"/>
          {position && <CircleMarker center={position} radius={8} pathOptions={{ color: '#ffffff', weight: 3, fillColor: '#0f766e', fillOpacity: 1 }}><Popup>Votre position GPS</Popup></CircleMarker>}
          {visible.map(item => <Marker key={item.id} position={item.coords}><Popup><div className="min-w-[190px]"><strong>{item.name}</strong><br/><span>{label(item.category)}</span><br/><span>{item.distance.toFixed(2)} km de votre position</span>{item.address && <><br/><span>{item.address}</span></>}{item.phone && <><br/><a href={'tel:' + item.phone}>{item.phone}</a></>}<br/><a href={mapsDirections(item.coords)} target="_blank" rel="noreferrer" className="font-bold text-teal-800">Itinéraire vers cette structure ↗</a><br/><small>Données : {item.source}</small></div></Popup></Marker>)}
        </MapContainer>
      </div>
      {error && <p role="alert" className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{error}</p>}
      {position && <div className="mt-4"><p className="text-sm font-bold text-slate-800">{visible.length} résultat(s) affiché(s) sur {items.length}</p>{visible.length > 0 && <ul className="mt-2 divide-y divide-slate-100">{visible.slice(0, 12).map(item => <li key={item.id} className="flex items-start justify-between gap-3 py-3"><div className="min-w-0"><p className="font-bold text-slate-900">{item.name}</p><p className="text-xs text-slate-500">{label(item.category)}{item.address ? ' · ' + item.address : ''}</p><a href={mapsDirections(item.coords)} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs font-bold text-teal-800 underline">Voir l’itinéraire</a></div><span className="whitespace-nowrap text-sm font-extrabold text-teal-800">{item.distance.toFixed(2)} km</span></li>)}</ul>}</div>}
      <p className="mt-3 text-xs leading-5 text-slate-500">La recherche couvre les hôpitaux, centres et postes de santé, cliniques, pharmacies, cabinets et districts sanitaires référencés dans OpenStreetMap. Les résultats peuvent rester incomplets : un établissement absent de la carte n’est pas nécessairement inexistant. La carte combine OpenStreetMap et les structures publiées dans l’annuaire Signal-Moi, validées par les équipes Santé. Vérifiez les horaires et contacts avant tout déplacement.</p>
      <p className="mt-2 text-xs text-slate-600">Pour vérifier les structures absentes de cette carte, consultez également le <a href="https://www.esante.sn/localisation/sedhiou" target="_blank" rel="noreferrer" className="font-bold text-teal-800 underline">référentiel sanitaire national ESANTE pour Sédhiou (CSSDOS)</a>. Les fiches doivent être vérifiées par les équipes Santé avant leur publication dans Signal-Moi.</p>
    </div>
  </section>
}
