import L from 'leaflet'
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'

// Icône HTML intégrée : évite les images Leaflet distantes qui peuvent échouer
// sur mobile ou selon la configuration Next.js (icône cassée et texte « Marker »).
const facilityIcon = (facility) => {
  const label = String(facility.type || facility.category || '').toLowerCase()
  const symbol = label.includes('pharm') ? '+' : label.includes('hôpital') || label.includes('hopital') ? '✚' : '●'
  return L.divIcon({
    className: 'signal-health-map-marker',
    html: `<span aria-hidden="true" style="display:flex;align-items:center;justify-content:center;width:34px;height:34px;border:3px solid #fff;border-radius:50% 50% 50% 4px;transform:rotate(-45deg);background:#56345f;color:#fff;font:bold 19px Arial;box-shadow:0 2px 8px rgba(20,20,30,.35)"><span style="transform:rotate(45deg)">${symbol}</span></span>`,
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
  </div>
}
