import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet'

const directionsFor = facility => facility.latitude != null && facility.longitude != null
  ? 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(facility.latitude + ',' + facility.longitude)
  : 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([facility.name, facility.address, facility.locality, facility.commune].filter(Boolean).join(', '))

export default function HealthFacilitiesMap({ facilities = [] }) {
  const located = facilities.filter(f => f.latitude != null && f.longitude != null && Number.isFinite(Number(f.latitude)) && Number.isFinite(Number(f.longitude)))
  const center = located.length ? [Number(located[0].latitude), Number(located[0].longitude)] : [14.5, -14.5]
  return <div className="h-[360px] w-full overflow-hidden rounded-2xl border border-slate-200">
    <MapContainer center={center} zoom={located.length ? 11 : 7} scrollWheelZoom={false} className="h-full w-full">
      <TileLayer attribution="&copy; OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      {located.map(f => <Marker key={f.id} position={[Number(f.latitude), Number(f.longitude)]}><Popup><div className="min-w-[190px]"><strong>{f.name}</strong><br/><span>{f.commune}{f.locality ? ', ' + f.locality : ''}</span>{f.address && <><br/><span>{f.address}</span></>}{f.phone && <><br/><a href={'tel:' + f.phone}>Appeler : {f.phone}</a></>}{f.services?.length > 0 && <><br/><small>Services : {f.services.join(', ')}</small></>}<br/><a href={directionsFor(f)} target="_blank" rel="noreferrer" className="font-bold text-emerald-800">Itinéraire ↗</a></div></Popup></Marker>)}
    </MapContainer>
  </div>
}
