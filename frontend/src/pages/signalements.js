import { useMemo, useState, useEffect } from 'react'
import Head from 'next/head'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { API_BASE } from '../config/api'

const SignalementsMap = dynamic(() => import('../components/Map/SignalementsMap'), {
  ssr: false,
  loading: () => <div className="flex h-[420px] items-center justify-center rounded-2xl bg-slate-100 text-slate-500">Chargement de la carte…</div>
})

const TYPE_LABELS = {
  violence: 'Violence', vol: 'Vol', probleme_eclairage: 'Éclairage',
  nid_de_poule: 'Nid-de-poule', incendie: 'Incendie', accident: 'Accident',
  autre: 'Autre', inondation: 'Inondation'
}
const STATUS_LABELS = {
  nouveau: 'Nouveau', en_cours: 'En cours', transfere: 'Transmis',
  traite: 'Traité', ferme: 'Clôturé', fermé: 'Clôturé', closed: 'Clôturé',
  sur_place: 'Intervention sur place', intervention_terminee: 'Intervention terminée'
}
const TYPE_ICONS = { violence: '⚠️', vol: '💰', probleme_eclairage: '💡', nid_de_poule: '🕳️', incendie: '🔥', accident: '🚗', inondation: '🌧️', autre: '📌' }

export default function SignalementsPublic() {
  const [signalements, setSignalements] = useState([])
  const [filter, setFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [location, setLocation] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [view, setView] = useState('list')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [authToken, setAuthToken] = useState('')
  const [confirmingId, setConfirmingId] = useState('')
  const [confirmationFeedback, setConfirmationFeedback] = useState({})

  useEffect(() => {
    if (typeof window !== 'undefined') setAuthToken(localStorage.getItem('token') || '')
  }, [])

  const submitConfirmation = async (item, confirmation) => {
    if (!authToken) { window.location.href = '/login'; return }
    setConfirmingId(String(item.id))
    setConfirmationFeedback(old => ({ ...old, [item.id]: '' }))
    try {
      const response = await fetch(`${API_BASE}/api/signalements/${item.id}/confirmations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ confirmation })
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload.error || 'Votre confirmation n’a pas pu être enregistrée.')
      setSignalements(old => old.map(row => String(row.id) === String(item.id) ? {
        ...row,
        confirmationsPresence: Number(payload.confirmations_presence || 0),
        confirmationsResolution: Number(payload.confirmations_resolution || 0)
      } : row))
      setConfirmationFeedback(old => ({ ...old, [item.id]: payload.message || 'Merci pour votre contribution.' }))
    } catch (error) {
      setConfirmationFeedback(old => ({ ...old, [item.id]: error.message }))
    } finally { setConfirmingId('') }
  }

  useEffect(() => {
    let active = true
    const fetchSignalements = async () => {
      try {
        const response = await fetch(`${API_BASE}/api/signalements/public?limit=200`)
        if (!response.ok) throw new Error('Le service des signalements est momentanément indisponible.')
        const data = await response.json()
        if (!active) return
        setSignalements(Array.isArray(data) ? data : Array.isArray(data?.signalements) ? data.signalements : [])
        setLoadError('')
      } catch (error) {
        if (active) setLoadError(error.message || 'Impossible de charger les signalements.')
      } finally {
        if (active) setLoading(false)
      }
    }
    fetchSignalements()
    const interval = setInterval(fetchSignalements, 60000)
    return () => { active = false; clearInterval(interval) }
  }, [])

  const types = useMemo(() => [...new Set(signalements.map(item => item.type).filter(Boolean))].sort(), [signalements])
  const filteredSignalements = useMemo(() => signalements.filter(item => {
    const normalizedSearch = search.trim().toLocaleLowerCase('fr')
    const haystack = [item.titre, item.description, item.localisation, item.type].filter(Boolean).join(' ').toLocaleLowerCase('fr')
    if (normalizedSearch && !haystack.includes(normalizedSearch)) return false
    if (filter !== 'all' && item.type !== filter) return false
    if (statusFilter !== 'all' && String(item.statut || 'nouveau').toLowerCase() !== statusFilter) return false
    if (location.trim() && !String(item.localisation || '').toLocaleLowerCase('fr').includes(location.trim().toLocaleLowerCase('fr'))) return false
    const created = item.createdAt ? new Date(item.createdAt) : null
    if (fromDate && (!created || created < new Date(`${fromDate}T00:00:00`))) return false
    if (toDate && (!created || created > new Date(`${toDate}T23:59:59`))) return false
    return true
  }), [signalements, search, filter, statusFilter, location, fromDate, toDate])

  const resetFilters = () => {
    setSearch(''); setLocation(''); setFilter('all'); setStatusFilter('all'); setFromDate(''); setToDate('')
  }
  const formatDate = value => value ? new Date(value).toLocaleDateString('fr-FR') : 'Date non renseignée'
  const statusClass = status => ['traite', 'ferme', 'fermé', 'closed'].includes(String(status || '').toLowerCase())
    ? 'bg-green-100 text-green-700'
    : ['en_cours', 'transfere', 'sur_place'].includes(String(status || '').toLowerCase())
      ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-700'

  return (
    <>
      <Head><title>Signalements citoyens - Signal-Moi</title><meta name="description" content="Consultez les signalements citoyens, recherchez par catégorie et localisation et explorez la carte des préoccupations." /></Head>
      <main className="signalements-page min-h-screen bg-slate-50 pt-16">
        <section className="relative overflow-hidden bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 py-16 text-white sm:py-20">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,_rgba(45,212,191,0.28),_transparent_30%),radial-gradient(circle_at_bottom_right,_rgba(16,185,129,0.25),_transparent_30%)] opacity-40" />
          <div className="relative mx-auto max-w-6xl px-4 text-center">
            <span className="mb-6 inline-flex rounded-full border border-emerald-200/20 bg-emerald-400/10 px-4 py-2 text-xs font-bold uppercase tracking-[0.26em] text-emerald-100">Observatoire citoyen</span>
            <h1 className="mx-auto max-w-4xl text-4xl font-extrabold tracking-tight md:text-5xl">Les préoccupations de nos communautés</h1>
            <p className="mx-auto mt-5 max-w-3xl text-lg leading-relaxed text-slate-200">Explorez les signalements publiés, recherchez les sujets qui concernent votre territoire et suivez leur évolution.</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/citizen/signalement" className="rounded-full bg-emerald-400 px-6 py-3 font-bold text-slate-950 transition hover:bg-emerald-300">+ Faire un signalement</Link>
              <a href="#explorer" className="rounded-full border border-white/30 px-6 py-3 font-semibold text-white transition hover:bg-white/10">Explorer les signalements</a>
            </div>
          </div>
        </section>

        <section id="explorer" className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4"><p className="text-sm text-slate-500">Signalements publiés</p><p className="mt-1 text-3xl font-extrabold text-slate-900">{signalements.length}</p></div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4"><p className="text-sm text-slate-500">Résultats affichés</p><p className="mt-1 text-3xl font-extrabold text-emerald-700">{filteredSignalements.length}</p></div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4"><p className="text-sm text-slate-500">En cours</p><p className="mt-1 text-3xl font-extrabold text-amber-600">{signalements.filter(s => ['en_cours', 'transfere', 'sur_place'].includes(String(s.statut || '').toLowerCase())).length}</p></div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4"><p className="text-sm text-slate-500">Géolocalisés</p><p className="mt-1 text-3xl font-extrabold text-blue-700">{signalements.filter(s => s.latitude != null && s.longitude != null).length}</p></div>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div><h2 className="text-2xl font-bold text-slate-900">Rechercher un signalement</h2><p className="mt-1 text-sm text-slate-500">Combinez les critères pour affiner les résultats.</p></div>
              <button type="button" onClick={resetFilters} className="self-start rounded-full border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Réinitialiser les filtres</button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <label className="text-sm font-semibold text-slate-700">Recherche par mot-clé<input value={search} onChange={e => setSearch(e.target.value)} placeholder="Titre, description…" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3 font-normal outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100" /></label>
              <label className="text-sm font-semibold text-slate-700">Localisation / commune<input value={location} onChange={e => setLocation(e.target.value)} placeholder="Ex. Sédhiou, quartier…" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3 font-normal outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100" /></label>
              <label className="text-sm font-semibold text-slate-700">Catégorie<select value={filter} onChange={e => setFilter(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-3 font-normal"><option value="all">Toutes les catégories</option>{types.map(type => <option key={type} value={type}>{TYPE_LABELS[type] || type}</option>)}</select></label>
              <label className="text-sm font-semibold text-slate-700">État du dossier<select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-3 font-normal"><option value="all">Tous les statuts</option>{Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
              <label className="text-sm font-semibold text-slate-700">Depuis le<input type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3 font-normal" /></label>
              <label className="text-sm font-semibold text-slate-700">Jusqu'au<input type="date" min={fromDate || undefined} value={toDate} onChange={e => setToDate(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3 font-normal" /></label>
            </div>
          </div>

          <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-2xl font-bold text-slate-900">Explorer les résultats</h2><p className="text-sm text-slate-500">{filteredSignalements.length} résultat(s) correspondant aux critères</p></div>
            <div className="inline-flex rounded-full border border-slate-200 bg-white p-1 shadow-sm">
              <button type="button" onClick={() => setView('list')} className={`rounded-full px-4 py-2 text-sm font-semibold ${view === 'list' ? 'bg-emerald-700 text-white' : 'text-slate-600'}`}>Liste</button>
              <button type="button" onClick={() => setView('map')} className={`rounded-full px-4 py-2 text-sm font-semibold ${view === 'map' ? 'bg-emerald-700 text-white' : 'text-slate-600'}`}>Carte</button>
            </div>
          </div>

          {loading ? <div className="py-16 text-center text-slate-500">Chargement des signalements…</div> : loadError ? <div role="alert" className="mt-5 rounded-2xl border border-red-200 bg-red-50 p-5 text-red-800">{loadError}<button type="button" onClick={() => window.location.reload()} className="ml-3 font-bold underline">Réessayer</button></div> : view === 'map' ? (
            <div className="mt-5"><SignalementsMap items={filteredSignalements} />{filteredSignalements.length > 0 && filteredSignalements.every(s => s.latitude == null || s.longitude == null) && <p className="mt-3 text-sm text-amber-700">Aucun résultat de cette sélection ne possède de coordonnées GPS.</p>}</div>
          ) : filteredSignalements.length === 0 ? (
            <div className="mt-5 rounded-3xl border border-dashed border-slate-300 bg-white py-14 text-center"><div className="mb-4 text-5xl">🔎</div><p className="font-semibold text-slate-700">Aucun signalement ne correspond à ces critères.</p><button type="button" onClick={resetFilters} className="mt-3 font-semibold text-emerald-700 underline">Effacer les filtres</button></div>
          ) : (
            <div className="mt-5 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {filteredSignalements.map(item => (
                <article key={item.id} className="signalement-card overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg">
                  <div className="p-5">
                    <div className="flex items-center justify-between gap-2"><span className="rounded-full bg-emerald-50 px-3 py-1 text-sm font-semibold text-emerald-800">{TYPE_ICONS[item.type] || '📍'} {TYPE_LABELS[item.type] || item.type || 'Autre'}</span><time className="text-xs text-slate-400">{formatDate(item.createdAt)}</time></div>
                    <h3 className="mt-4 text-xl font-bold text-slate-900">{item.titre || 'Signalement citoyen'}</h3>
                    <p className="mt-2 line-clamp-3 text-sm leading-6 text-slate-600">{item.description || 'Aucune description complémentaire.'}</p>
                    <div className="mt-4 flex items-start justify-between gap-3 text-sm"><span className="text-slate-500">📍 {item.localisation || 'Localisation non précisée'}</span><span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass(item.statut)}`}>{STATUS_LABELS[item.statut] || STATUS_LABELS[String(item.statut || '').toLowerCase()] || 'Nouveau'}</span></div>
                    <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">Confirmation communautaire</p>
                      <p className="mt-1 text-xs text-slate-500">Votre avis aide à actualiser la situation. Il ne remplace pas une vérification officielle.</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button type="button" disabled={confirmingId === String(item.id)} onClick={() => submitConfirmation(item, 'toujours_present')} className="rounded-full border border-emerald-300 bg-white px-3 py-2 text-xs font-semibold text-emerald-800 disabled:opacity-50">Toujours présent ({item.confirmationsPresence || 0})</button>
                        <button type="button" disabled={confirmingId === String(item.id)} onClick={() => submitConfirmation(item, 'semble_resolu')} className="rounded-full border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50">Semble résolu ({item.confirmationsResolution || 0})</button>
                      </div>
                      {confirmationFeedback[item.id] && <p role="status" className="mt-2 text-xs text-slate-600">{confirmationFeedback[item.id]}</p>}
                      {!authToken && <p className="mt-2 text-xs text-slate-500">Connectez-vous pour contribuer.</p>}
                    </div>
                    <Link href={`/citizen/signalement/${item.id}`} className="mt-4 inline-flex rounded-full bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800">Consulter le dossier</Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
        <section className="bg-gradient-to-r from-emerald-800 to-teal-700 py-14 text-center text-white"><div className="mx-auto max-w-3xl px-4"><h2 className="text-3xl font-bold">Une préoccupation dans votre communauté ?</h2><p className="mt-3 text-emerald-50">Participez à l'amélioration de votre cadre de vie en partageant une information utile et vérifiable.</p><Link href="/citizen/signalement" className="mt-6 inline-flex rounded-full bg-white px-7 py-3 font-bold text-emerald-800 hover:bg-emerald-50">Faire un signalement</Link></div></section>
      </main>
    </>
  )
}
