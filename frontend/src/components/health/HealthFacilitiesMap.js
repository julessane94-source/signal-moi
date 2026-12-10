import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet'
export default function HealthFacilitiesMap({ facilities = [] }) {
  const located = facilities.filter(f => f.latitude != null && f.longitude != null && Number.isFinite(Number(f.latitude)) && Number.isFinite(Number(f.longitude)))
  const center = located.length ? [Number(located[0].latitude), Number(located[0].longitude)] : [14.5, -14.5]
  return <div className="h-[360px] w-full overflow-hidden rounded-2xl border border-slate-200">
    <MapContainer center={center} zoom={located.length ? 11 : 7} scrollWheelZoom={false} className="h-full w-full">
      <TileLayer attribution="&copy; OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      {located.map(f => <Marker key={f.id} position={[Number(f.latitude), Number(f.longitude)]}><Popup><strong>{f.name}</strong><br />{f.commune}{f.locality ? ', ' + f.locality : ''}</Popup></Marker>)}
    </MapContainer>
  </div>
}
