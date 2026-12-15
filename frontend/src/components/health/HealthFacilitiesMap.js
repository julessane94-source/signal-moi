import L from 'leaflet'
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'

// Pharmacies : croix verte. Toutes les autres structures sanitaires : croix rouge.
const facilityIcon = (facility) => {
  const type = String(facility.facility_type || facility.type || facility.category || '').toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').replace(/[\\s-]+/g, '_')
  const isPharmacy = ['pharmacie', 'pharmacy', 'drugstore'].includes(type) || type.includes('pharm')
  const color = isPharmacy ? '#16a34a' : '#dc2626'
  const cross = '<span style="position:absolute;left:50%;top:50%;width:24px;height:8px;border-radius:2px;background:#fff;transform:translate(-50%,-50%)"></span><span style="position:absolute;left:50%;top:50%;width:8px;height:24px;border-radius:2px;background:#fff;transform:translate(-50%,-50%)"></span>'
  return L.divIcon({
    className: 'signal-health-map-marker',
    html: `<span role="img" aria-label="${isPharmacy ? 'Pharmacie' : 'Structure de santé'}" style="position:relative;display:block;width:34px;height:34px;border:2px solid #fff;border-radius:50% 50% 50% 4px;transform:rotate(-45deg);background:${color};box-shadow:0 2px 8px rgba(20,20,30,.35)">${cross}</span>`,
    iconSize: [34, 42],
    iconAnchor: [17, 40],
    popupAnchor: [0, -36]
  })
}

const directionsFor = facility => facility.latitude != null && facility.longitude != null
  ? 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(facility.latitude + ',' + facility.longitude)
  : 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([facility.name, facility.address, facility.locality, facility.commune].filter(Boolean).join(', '))

export default function HealthFacilitiesMap({ facilities = [] }) {
  const located = facilities.filter(f => f.latitude != null && f.longitude != null && Number.isFinite(Number(f.latitude)) && Number.isFinite(Number(f.longitude)))
  const center = located.length ? [Number(located[0].latitude), Number(located[0].longitude)] : [14.5, -14.5]
  return <div className="h-[360px] w-full overflow-hidden rounded-2xl border border-slate-200">
    <MapContainer center={center} zoom={located.length ? 11 : 7} scrollWheelZoom={false} className="h-full w-full">
      <TileLayer attribution="&copy; OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      {located.map(f => <Marker key={f.id} position={[Number(f.latitude), Number(f.longitude)]} icon={facilityIcon(f)}><Popup><div className="min-w-[190px]"><strong>{f.name}</strong><br/><span>{f.commune}{f.locality ? ', ' + f.locality : ''}</span>{f.address && <><br/><span>{f.address}</span></>}{f.phone && <><br/><a href={'tel:' + f.phone}>Appeler : {f.phone}</a></>}{f.services?.length > 0 && <><br/><small>Services : {f.services.join(', ')}</small></>}<br/><a href={directionsFor(f)} target="_blank" rel="noreferrer" className="font-bold text-violet-800">Obtenir un itinéraire ↗</a></div></Popup></Marker>)}
    </MapContainer>
    <div className="flex flex-wrap items-center gap-4 bg-white px-3 py-2 text-xs font-semibold text-slate-700">
      <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="relative inline-block h-5 w-5 rounded-full bg-green-600"><span className="absolute left-1/2 top-1/2 h-1 w-3 -translate-x-1/2 -translate-y-1/2 bg-white"/><span className="absolute left-1/2 top-1/2 h-3 w-1 -translate-x-1/2 -translate-y-1/2 bg-white"/></span> Pharmacie</span>
      <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="relative inline-block h-5 w-5 rounded-full bg-red-600"><span className="absolute left-1/2 top-1/2 h-1 w-3 -translate-x-1/2 -translate-y-1/2 bg-white"/><span className="absolute left-1/2 top-1/2 h-3 w-1 -translate-x-1/2 -translate-y-1/2 bg-white"/></span> Hôpital, centre, poste, district et autre structure de santé</span>
    </div>
  </div>
}
