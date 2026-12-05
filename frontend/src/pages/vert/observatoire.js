import { useCallback, useEffect, useMemo, useState } from 'react'
import Head from 'next/head'
import Link from 'next/link'
import { useAuth } from '../../context/AuthContext'
import { API_BASE } from '../../config/api'

const statuses = [
  ['nouveau', 'Nouveau'], ['en_verification', 'En vérification'], ['confirme', 'Confirmé'],
  ['transmis', 'Transmis'], ['en_cours', 'En cours'], ['resolu', 'Résolu'], ['rejete', 'Rejeté'],
]
const categories = [
  ['dechets', 'Déchets'], ['eau', 'Eau'], ['biodiversite', 'Biodiversité'], ['foret', 'Forêt'],
  ['pollution', 'Pollution'], ['erosion', 'Érosion'], ['climat', 'Climat'], ['autre', 'Autre'],
]
const label = (items, value) => items.find(([key]) => key === value)?.[1] || value || '—'
const roleAllowed = (role) => ['admin', 'administrateur', 'environnement', 'environnementaliste', 'coordinateur_vert', 'relais_vert'].includes(String(role || '').trim().toLowerCase())
const number = (value) => new Intl.NumberFormat('fr-FR').format(Number(value || 0))

export default function VertObservatoire() {
  const { user, loading: authLoading } = useAuth()
  const [summary, setSummary] = useState(null)
  const [reports, setReports] = useState([])
  const [team, setTeam] = useState([])
  const [selected, setSelected] = useState(null)
  const [events, setEvents] = useState([])
  const [filters, setFilters] = useState({ status: '', category: '', commune: '' })
  const [nextStatus, setNextStatus] = useState('')
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const role = String(user?.role || '').trim().toLowerCase()
  const canManageAlerts = ['admin', 'administrateur', 'environnement', 'coordinateur_vert'].includes(role)
  const canSeeTeam = ['admin', 'administrateur', 'environnement', 'coordinateur_vert'].includes(role)
  const token = typeof window !== 'undefined' ? window.localStorage.getItem('token') : null
  const headers = useMemo(() => token ? { Authorization: `Bearer ${token}` } : {}, [token])

  const load = useCallback(async () => {
    if (!user || !token || !roleAllowed(user.role)) return
    setBusy(true); setError('')
    try {
      const query = new URLSearchParams({ limit: '100' })
      Object.entries(filters).forEach(([key, value]) => { if (value) query.set(key, value) })
      const requests = [
        fetch(`${API_BASE}/api/environmental/reports/summary`, { headers }),
        fetch(`${API_BASE}/api/environmental/reports?${query.toString()}`, { headers }),
      ]
      if (canSeeTeam) requests.push(fetch(`${API_BASE}/api/environmental/team`, { headers }))
      const responses = await Promise.all(requests.map(async (request) => {
        const response = await request
        let data = {}
        try {
          data = await response.json()
        } catch {
          data = { error: `Le serveur a envoyé une réponse illisible (HTTP ${response.status}).` }
        }
        return { ok: response.ok, status: response.status, data }
      }))
      const failed = responses.find((response) => !response.ok)
      if (failed) throw new Error(failed.data.error || 'Impossible de charger les informations pour le moment.')
      setSummary(responses[0].data); setReports(responses[1].data.reports || [])
      setTeam(canSeeTeam ? responses[2].data.team || [] : [])
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }, [user, token, headers, filters, canSeeTeam])

  useEffect(() => { load() }, [load])

  const openReport = async (report) => {
    setSelected(report); setEvents([]); setNextStatus(report.status); setComment('')
    try {
      const response = await fetch(`${API_BASE}/api/environmental/reports/${report.id}/events`, { headers })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Historique indisponible.')
      setEvents(data.events || [])
    } catch (err) { setError(err.message) }
  }

  const updateStatus = async (event) => {
    event.preventDefault(); if (!selected || !nextStatus) return
    setBusy(true); setError(''); setNotice('')
    try {
      const response = await fetch(`${API_BASE}/api/environmental/reports/${selected.id}/status`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ status: nextStatus, comment }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Mise à jour impossible.')
      setNotice('L’état de l’alerte et son historique ont été mis à jour.')
      await load()
      await openReport(data.report)
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }

  const maxCategory = Math.max(1, ...(summary?.categories || []).map((item) => Number(item.count)))
  const maxCommune = Math.max(1, ...(summary?.communes || []).map((item) => Number(item.count)))
  const maxMonth = Math.max(1, ...(summary?.monthly || []).map((item) => Number(item.count)))

  if (authLoading) return <main className="min-h-screen bg-emerald-50 p-8 text-slate-600">Chargement…</main>
  if (!user) return <main className="min-h-screen bg-emerald-50 p-8"><h1 className="text-2xl font-bold">Connexion requise</h1><p className="mt-2">Connectez-vous avec un compte responsable Signal-Moi Vert.</p><Link className="mt-4 inline-block font-bold text-emerald-800 underline" href="/login">Se connecter</Link></main>
  if (!roleAllowed(user.role)) return <main className="min-h-screen bg-emerald-50 p-8"><h1 className="text-2xl font-bold">Accès réservé</h1><p className="mt-2">Cet observatoire est réservé aux administrateurs et responsables environnementaux habilités.</p><Link className="mt-4 inline-block font-bold text-emerald-800 underline" href="/vert">Retour à Signal-Moi Vert</Link></main>

  return <>
    <Head><title>Observatoire environnemental | Signal-Moi Vert</title><meta name="description" content="Suivi des alertes et indicateurs territoriaux Signal-Moi Vert." /></Head>
    <main className="vert-interface min-h-screen bg-[#f2f7f3] px-4 pb-16 pt-28 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div><p className="text-xs font-bold uppercase tracking-[.2em] text-emerald-700">Pilotage territorial</p><h1 className="mt-2 text-3xl font-black text-slate-950 sm:text-4xl">Observatoire Signal-Moi Vert</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">Consultez les alertes reçues, leur état de traitement et les informations disponibles pour les communes suivies.</p></div>
          <div className="flex flex-wrap gap-2"><Link href="/vert/observatoire-territoire" className="rounded-xl bg-emerald-800 px-4 py-3 text-sm font-bold text-white">Voir les cartes et les relevés ↗</Link><Link href="/vert" className="rounded-xl border border-emerald-200 bg-white px-4 py-3 text-sm font-bold text-emerald-900">← Espace Vert</Link></div>
        </div>

        {error && <p role="alert" className="mt-6 rounded-xl bg-rose-50 p-4 text-sm text-rose-800">{error}</p>}
        {notice && <p role="status" className="mt-6 rounded-xl bg-emerald-100 p-4 text-sm text-emerald-900">{notice}</p>}

        {canSeeTeam && <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><p className="text-xs font-bold uppercase tracking-[.18em] text-emerald-700">Coordination opérationnelle</p><h2 className="mt-1 text-xl font-extrabold text-slate-950">Équipe environnementale</h2><p className="mt-1 text-sm text-slate-600">{role === 'coordinateur_vert' ? 'Membres actifs affectés à votre commune.' : 'Vue d’ensemble des membres actifs et de leurs affectations.'}</p></div>
            <span className="rounded-full bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-900">{team.length} membre(s) actif(s)</span>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {team.map((member) => <article key={member.id} className="rounded-xl border border-slate-200 p-4">
              <p className="font-bold text-slate-900">{[member.prenom, member.nom].filter(Boolean).join(' ') || 'Membre Vert'}</p>
              <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-emerald-800">{member.role === 'environnement' ? 'Supervision générale' : member.role === 'environnementaliste' ? 'Environnementaliste' : member.role === 'coordinateur_vert' ? 'Coordinateur Vert' : 'Relais Vert'}</p>
              <p className="mt-2 text-sm text-slate-600">{member.quartier || 'Affectation non renseignée'}</p>
            </article>)}
            {!team.length && <p className="rounded-xl border border-dashed border-slate-300 p-5 text-sm text-slate-500">Aucun membre Vert actif dans ce périmètre.</p>}
          </div>
        </section>}

        <section className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ['Alertes enregistrées', summary?.totals?.total, '📋'],
            ['Alertes actives', summary?.totals?.active, '🔎'],
            ['Alertes résolues', summary?.totals?.resolved, '🌱'],
            ['Avec position GPS', summary?.totals?.geolocated, '📍'],
          ].map(([title, value, icon]) => <article key={title} className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm"><div className="flex items-center justify-between text-sm font-semibold text-slate-600"><span>{title}</span><span className="text-2xl">{icon}</span></div><p className="mt-3 text-3xl font-black text-emerald-800">{summary ? number(value) : '—'}</p></article>)}
        </section>

        <section className="mt-8 grid gap-6 lg:grid-cols-2">
          <article className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <h2 className="text-lg font-extrabold text-slate-950">Alertes par catégorie</h2><p className="mt-1 text-xs text-slate-500">Répartition des observations enregistrées.</p>
            <div className="mt-5 space-y-4">{(summary?.categories || []).map((item) => <div key={item.category}><div className="mb-1 flex justify-between gap-3 text-sm"><span className="font-medium text-slate-700">{label(categories, item.category)}</span><strong className="text-slate-900">{number(item.count)}</strong></div><div className="h-2.5 overflow-hidden rounded-full bg-emerald-50"><div className="h-full rounded-full bg-emerald-600" style={{ width: `${Math.max(3, Number(item.count) / maxCategory * 100)}%` }} /></div></div>)}</div>
            {!summary?.categories?.length && <p className="mt-5 text-sm text-slate-500">Aucune donnée pour le moment.</p>}
          </article>
          <article className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <h2 className="text-lg font-extrabold text-slate-950">Observations par commune</h2><p className="mt-1 text-xs text-slate-500">Première base de comparaison pour orienter le diagnostic, sans préjuger des besoins réels.</p>
            <div className="mt-5 space-y-4">{(summary?.communes || []).map((item) => <div key={item.commune}><div className="mb-1 flex justify-between gap-3 text-sm"><span className="font-medium text-slate-700">{item.commune}</span><strong className="text-slate-900">{number(item.count)} <span className="font-normal text-slate-500">({number(item.active)} actives)</span></strong></div><div className="h-2.5 overflow-hidden rounded-full bg-emerald-50"><div className="h-full rounded-full bg-teal-600" style={{ width: `${Math.max(3, Number(item.count) / maxCommune * 100)}%` }} /></div></div>)}</div>
            {!summary?.communes?.length && <p className="mt-5 text-sm text-slate-500">Les communes apparaîtront après les premiers signalements.</p>}
          </article>
          <article className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 lg:col-span-2">
            <h2 className="text-lg font-extrabold text-slate-950">Évolution mensuelle</h2><p className="mt-1 text-xs text-slate-500">Signalements reçus au cours des six derniers mois.</p>
            <div className="mt-6 flex min-h-40 items-end gap-3">{(summary?.monthly || []).map((item) => <div key={item.month} className="flex min-w-0 flex-1 flex-col items-center gap-2"><span className="text-xs font-bold text-slate-700">{number(item.count)}</span><div className="flex h-28 w-full items-end rounded-t-lg bg-emerald-50"><div className="w-full rounded-t-lg bg-emerald-600" style={{ height: `${Math.max(5, Number(item.count) / maxMonth * 100)}%` }} /></div><span className="text-[10px] text-slate-500">{new Date(`${item.month}-01T00:00:00`).toLocaleDateString('fr-FR', { month: 'short', year: '2-digit' })}</span></div>)}</div>
            {!summary?.monthly?.length && <p className="mt-4 text-sm text-slate-500">Les tendances apparaîtront avec l’historique des données.</p>}
          </article>
        </section>

        <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-emerald-700">Gestion opérationnelle</p><h2 className="mt-1 text-xl font-extrabold text-slate-950">Registre des alertes</h2></div><button onClick={load} disabled={busy} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50">{busy ? 'Actualisation…' : 'Actualiser'}</button></div>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <select aria-label="Filtrer par statut" value={filters.status} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))} className="rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm text-slate-800"><option value="">Tous les statuts</option>{statuses.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
            <select aria-label="Filtrer par catégorie" value={filters.category} onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))} className="rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm text-slate-800"><option value="">Toutes les catégories</option>{categories.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
            <select aria-label="Filtrer par commune" value={filters.commune} onChange={(e) => setFilters((f) => ({ ...f, commune: e.target.value }))} className="rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm text-slate-800"><option value="">Toutes les communes</option>{(summary?.communes || []).map((item) => <option key={item.commune} value={item.commune}>{item.commune}</option>)}</select>
          </div>
          <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_.9fr]">
            <div className="space-y-3">{reports.map((report) => <button key={report.id} onClick={() => openReport(report)} className={`w-full rounded-xl border p-4 text-left transition ${selected?.id === report.id ? 'border-emerald-500 bg-emerald-50' : 'border-slate-200 hover:border-emerald-300'}`}><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs font-bold uppercase tracking-wide text-emerald-700">{label(categories, report.category)} · {report.commune}</span><span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700">{label(statuses, report.status)}</span></div><p className="mt-2 font-bold text-slate-950">{report.title}</p><p className="mt-1 line-clamp-2 text-sm text-slate-600">{report.description}</p><p className="mt-2 text-xs text-slate-400">{report.locality || 'Localité non précisée'} · {new Date(report.created_at).toLocaleDateString('fr-FR')}</p></button>)}
              {!reports.length && <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">Aucune alerte ne correspond à ces filtres.</p>}</div>
            <aside className="rounded-xl bg-slate-50 p-4 sm:p-5">
              {!selected ? <p className="text-sm text-slate-500">Sélectionnez une alerte pour consulter son historique et actualiser son statut.</p> : <>
                <p className="text-xs font-bold uppercase tracking-wide text-emerald-700">Fiche de suivi</p><h3 className="mt-2 text-lg font-extrabold text-slate-950">{selected.title}</h3><p className="mt-1 text-sm text-slate-600">{selected.commune} · {selected.locality || 'Localité non précisée'}</p>
                {selected.latitude != null && selected.longitude != null && <a className="mt-2 inline-block text-sm font-semibold text-emerald-800 underline" href={`https://www.openstreetmap.org/?mlat=${selected.latitude}&mlon=${selected.longitude}#map=16/${selected.latitude}/${selected.longitude}`} target="_blank" rel="noreferrer">Voir la localisation GPS</a>}
                <h4 className="mt-5 text-sm font-bold text-slate-800">Historique des étapes</h4><ol className="mt-3 space-y-3 border-l-2 border-emerald-200 pl-4">{events.map((item) => <li key={item.id} className="relative"><span className="absolute -left-[22px] top-1 h-3 w-3 rounded-full bg-emerald-600 ring-4 ring-slate-50" /><p className="text-sm font-bold text-slate-800">{label(statuses, item.new_status)}</p><p className="text-xs text-slate-500">{new Date(item.created_at).toLocaleString('fr-FR')}</p>{item.comment && <p className="mt-1 text-sm text-slate-600">{item.comment}</p>}</li>)}</ol>
                {canManageAlerts && <form onSubmit={updateStatus} className="mt-6 space-y-3 border-t border-slate-200 pt-5"><label className="block text-sm font-bold text-slate-800" htmlFor="vert-next-status">Mettre à jour le statut</label><select id="vert-next-status" value={nextStatus} onChange={(e) => setNextStatus(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm">{statuses.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select><textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} rows={3} placeholder="Commentaire de suivi (facultatif)" className="w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm" /><button disabled={busy} className="w-full rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white disabled:opacity-50">Enregistrer l’étape</button></form>}{!canManageAlerts && <p className="mt-5 border-t border-slate-200 pt-4 text-xs text-slate-500">Consultation seule : la mise à jour du statut est réservée au coordinateur Vert et à la supervision.</p>}
              </>}
            </aside>
          </div>
        </section>

        <section className="mt-8 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 sm:p-6">
          <p className="text-xs font-bold uppercase tracking-[.18em] text-emerald-800">Préparation du pilote territorial</p><h2 className="mt-2 text-xl font-extrabold text-emerald-950">Sept communes proposées pour le pilote</h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-emerald-900">Les volumes de signalements aident à repérer les zones à approfondir, mais ne suffisent pas à choisir les communes. La sélection finale devra croiser les observations citoyennes, les visites de terrain, la vulnérabilité environnementale, l’engagement des collectivités et la présence de relais communautaires.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {[
              ['Sédhiou', 'Déchets, assainissement et cadre de vie'],
              ['Djirédji', 'Mangrove, biodiversité et restauration des écosystèmes'],
              ['Goudomp', 'Eau, pêche et milieux estuariens'],
              ['Oudoucar', 'Ressources en eau, salinisation et agriculture'],
              ['Bona', 'Forêts, sols et résilience des terroirs'],
              ['Diannah Malary', 'Vallées rizicoles, eau et adaptation agricole'],
              ['Diannah Ba', 'Bassin du Soumboundou, eau et vulnérabilité hydroclimatique'],
            ].map(([commune, enjeu], i) => <article key={commune} className="rounded-xl border border-emerald-200 bg-white/90 p-4">
              <p className="text-xs font-bold uppercase text-emerald-700">Commune pilote 0{i + 1}</p>
              <p className="mt-1 font-bold text-slate-900">{commune}</p>
              <p className="mt-2 text-xs leading-5 text-slate-600">{enjeu}</p>
              <p className="mt-2 text-[11px] font-semibold text-amber-700">Proposée — validation terrain requise</p>
            </article>)}
          </div>
          <p className="mt-4 text-xs leading-5 text-emerald-900">Les sept communes constituent le périmètre proposé du pilote. Les profils environnementaux sont des axes d'investigation fondés sur les sources documentaires disponibles ; ils devront être vérifiés avec les collectivités, les services techniques et les communautés avant toute validation définitive.</p>
        </section>
      </div>
    </main>
  </>
}
