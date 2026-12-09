import { useCallback, useEffect, useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import Head from 'next/head'
import Link from 'next/link'
import { useAuth } from '../../context/AuthContext'
import { API_BASE } from '../../config/api'

const AlertsMap = dynamic(() => import('../../components/vert/AlertsMap'), { ssr: false, loading: () => <div className="flex h-[440px] items-center justify-center rounded-2xl bg-emerald-50 text-sm text-emerald-800">Chargement de la carte…</div> })
const communes = ['Sédhiou', 'Djirédji', 'Goudomp', 'Oudoucar', 'Bona', 'Diannah Malary', 'Diannah Ba']
const roles = ['admin', 'administrateur', 'environnement', 'environnementaliste', 'coordinateur_vert', 'relais_vert']
const themes = [['dechets', 'Déchets'], ['eau', 'Eau'], ['climat', 'Risques climatiques']]
const taxa = [['faune', 'Faune'], ['flore', 'Flore'], ['champignon', 'Champignon'], ['autre', 'Autre']]
const inputClass = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm text-slate-800'
const emptyObservation = { commune: 'Sédhiou', locality: '', theme: 'dechets', indicator: 'Dépôts sauvages recensés', value: '', unit: 'sites', severity: 'moderee', notes: '', latitude: '', longitude: '', observedAt: '' }
const emptySpecies = { commune: 'Sédhiou', locality: '', speciesName: '', scientificName: '', taxon: 'flore', habitat: '', conservationStatus: '', abundance: '', threats: '', notes: '', latitude: '', longitude: '', observedAt: '' }
const fmt = (n) => new Intl.NumberFormat('fr-FR').format(Number(n || 0))

export default function VertTerritoryObservatory() {
  const { user, loading: authLoading } = useAuth()
  const token = typeof window !== 'undefined' ? window.localStorage.getItem('token') : null
  const headers = useMemo(() => token ? { Authorization: `Bearer ${token}` } : {}, [token])
  const [alerts, setAlerts] = useState([])
  const [observations, setObservations] = useState([])
  const [species, setSpecies] = useState([])
  const [habitats, setHabitats] = useState([])
  const [report, setReport] = useState(null)
  const [national, setNational] = useState(null)
  const [habitatForm, setHabitatForm] = useState({ commune: 'Sédhiou', locality: '', habitatName: '', habitatType: 'mangrove', ecologicalState: 'non_evalue', areaEstimate: '', areaUnit: 'ha', threats: '', notes: '', latitude: '', longitude: '', observedAt: '' })
  const [filterCommune, setFilterCommune] = useState('')
  const [tab, setTab] = useState('carte')
  const [observation, setObservation] = useState(emptyObservation)
  const [record, setRecord] = useState(emptySpecies)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [period, setPeriod] = useState({ from: '', to: '' })
  const role = String(user?.role || '').trim().toLowerCase()
  const isGlobal = ['admin', 'administrateur', 'environnement'].includes(role)
  const isRelay = role === 'relais_vert'
  const canWriteEcology = ['admin', 'administrateur', 'environnement', 'environnementaliste'].includes(role)
  const canVerifyEcology = canWriteEcology
  const assignedCommune = String(user?.quartier || '').trim()
  const hasAssignedCommune = assignedCommune && !['non renseigne', 'non renseigné', '-', '—'].includes(assignedCommune.toLowerCase())
  const visibleCommunes = isGlobal ? communes : hasAssignedCommune ? [assignedCommune] : []

  useEffect(() => {
    if (hasAssignedCommune && !isGlobal) {
      setObservation((current) => ({ ...current, commune: assignedCommune }))
      setRecord((current) => ({ ...current, commune: assignedCommune }))
      setHabitatForm((current) => ({ ...current, commune: assignedCommune }))
    }
  }, [assignedCommune, hasAssignedCommune, isGlobal])

  const load = useCallback(async () => {
    if (!token || !user || !roles.includes(String(user.role || '').toLowerCase())) return
    setBusy(true); setError('')
    try {
      const q = !isGlobal && hasAssignedCommune
        ? `?commune=${encodeURIComponent(assignedCommune)}`
        : filterCommune ? `?commune=${encodeURIComponent(filterCommune)}` : ''
      const requests = [
        fetch(`${API_BASE}/api/environmental/map/alerts${q}`, { headers }),
        fetch(`${API_BASE}/api/environmental/observations${q}`, { headers }),
      ]
      if (!isRelay) {
        requests.push(fetch(`${API_BASE}/api/environmental/reports/periodic`, { headers }))
        requests.push(fetch(`${API_BASE}/api/environmental/biodiversity${q}`, { headers }))
        requests.push(fetch(`${API_BASE}/api/environmental/habitats${q}`, { headers }))
      }
      if (isGlobal) requests.push(fetch(`${API_BASE}/api/environmental/observatory/national`, { headers }))
      const responses = await Promise.all(requests)
      const values = await Promise.all(responses.map(async (response) => {
        let data = {}
        try {
          data = await response.json()
        } catch {
          data = { error: `Réponse serveur illisible (HTTP ${response.status}).` }
        }
        return { ok: response.ok, status: response.status, data }
      }))
      const failed = values.find((value) => !value.ok)
      if (failed) throw new Error(failed.data.error || `Chargement des données impossible (HTTP ${failed.status}).`)
      setAlerts(values[0].data.alerts || [])
      setObservations(values[1].data.observations || [])
      setReport(isRelay ? null : values[2].data)
      setSpecies(isRelay ? [] : values[3].data.records || [])
      setHabitats(isRelay ? [] : values[4].data.habitats || [])
      setNational(isGlobal ? values[5]?.data || null : null)
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }, [token, user, headers, filterCommune, isGlobal, isRelay, assignedCommune, hasAssignedCommune])

  useEffect(() => { load() }, [load])

  const saveObservation = async (e) => {
    e.preventDefault(); setBusy(true); setError(''); setNotice('')
    try {
      const res = await fetch(`${API_BASE}/api/environmental/observations`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ ...observation, value: observation.value === '' ? null : Number(observation.value),
          latitude: observation.latitude === '' ? null : Number(observation.latitude),
          longitude: observation.longitude === '' ? null : Number(observation.longitude) }),
      })
      const data = await res.json(); if (!res.ok) throw new Error(data.error || 'Enregistrement impossible.')
      setObservation({ ...emptyObservation, commune: hasAssignedCommune && !isGlobal ? assignedCommune : emptyObservation.commune }); setNotice('Le relevé environnemental a été enregistré.'); await load()
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }

  const saveSpecies = async (e) => {
    e.preventDefault(); setBusy(true); setError(''); setNotice('')
    try {
      const res = await fetch(`${API_BASE}/api/environmental/biodiversity`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ ...record,
          latitude: record.latitude === '' ? null : Number(record.latitude),
          longitude: record.longitude === '' ? null : Number(record.longitude) }),
      })
      const data = await res.json(); if (!res.ok) throw new Error(data.error || 'Enregistrement impossible.')
      setRecord({ ...emptySpecies, commune: hasAssignedCommune && !isGlobal ? assignedCommune : emptySpecies.commune }); setNotice('Observation ajoutée au registre. Elle reste « à vérifier » jusqu’à validation.'); await load()
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }


  const saveHabitat = async (e) => {
    e.preventDefault(); setBusy(true); setError(''); setNotice('')
    try {
      const res = await fetch(`${API_BASE}/api/environmental/habitats`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ ...habitatForm,
          areaEstimate: habitatForm.areaEstimate === '' ? null : Number(habitatForm.areaEstimate),
          latitude: habitatForm.latitude === '' ? null : Number(habitatForm.latitude),
          longitude: habitatForm.longitude === '' ? null : Number(habitatForm.longitude) }),
      })
      const data = await res.json(); if (!res.ok) throw new Error(data.error || 'Enregistrement impossible.')
      setHabitatForm({ commune: hasAssignedCommune && !isGlobal ? assignedCommune : 'Sédhiou', locality: '', habitatName: '', habitatType: 'mangrove', ecologicalState: 'non_evalue', areaEstimate: '', areaUnit: 'ha', threats: '', notes: '', latitude: '', longitude: '', observedAt: '' })
      setNotice('Habitat ajouté au registre, en attente de vérification.'); await load()
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }

  const verify = async (id, verificationStatus) => {
    setError(''); setNotice('')
    try {
      const res = await fetch(`${API_BASE}/api/environmental/biodiversity/${id}/verification`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ verificationStatus }),
      })
      const data = await res.json(); if (!res.ok) throw new Error(data.error || 'Validation impossible.')
      setNotice('Statut de vérification actualisé.'); await load()
    } catch (e) { setError(e.message) }
  }


  const verifyHabitat = async (id, verificationStatus) => {
    setError(''); setNotice('')
    try {
      const res = await fetch(`${API_BASE}/api/environmental/habitats/${id}/verification`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ verificationStatus }),
      })
      const data = await res.json(); if (!res.ok) throw new Error(data.error || 'Validation impossible.')
      setNotice('Statut de vérification de l’habitat actualisé.'); await load()
    } catch (e) { setError(e.message) }
  }

  const generateReport = async () => {
    setBusy(true); setError('')
    try {
      const params = new URLSearchParams()
      if (period.from) params.set('from', period.from)
      if (period.to) params.set('to', period.to)
      const res = await fetch(`${API_BASE}/api/environmental/reports/periodic?${params}`, { headers })
      const data = await res.json(); if (!res.ok) throw new Error(data.error || 'Rapport indisponible.')
      setReport(data); setTab('rapport')
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }

  if (authLoading) return <main className="min-h-screen p-8">Chargement…</main>
  if (!user) return <main className="min-h-screen p-8"><h1 className="text-2xl font-bold">Connexion requise</h1><Link href="/login" className="text-emerald-800 underline">Se connecter</Link></main>
  if (!roles.includes(String(user.role || '').toLowerCase())) return <main className="min-h-screen p-8">Accès réservé aux responsables Signal-Moi Vert.</main>

  const field = (label, value, onChange, type = 'text', required = false) => (
    <label className="block text-sm font-semibold text-slate-700">{label}
      <input className={`${inputClass} mt-1`} type={type} value={value} onChange={onChange} required={required} />
    </label>
  )
  const selectField = (label, value, onChange, options) => (
    <label className="block text-sm font-semibold text-slate-700">{label}
      <select className={`${inputClass} mt-1`} value={value} onChange={onChange}>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
    </label>
  )

  return <>
    <Head><title>Observatoire territorial | Signal-Moi Vert</title><meta name="description" content="Cartes, observations environnementales et suivi des communes." /><link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" /></Head>
    <main className="vert-interface min-h-screen bg-[#f2f7f3] px-4 pb-16 pt-28 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div><p className="text-xs font-bold uppercase tracking-[.2em] text-emerald-700">{isGlobal ? 'Signal-Moi Vert · 7 communes pilotes proposées' : 'Signal-Moi Vert · votre zone d’affectation'}</p><h1 className="mt-2 text-3xl font-black text-slate-950 sm:text-4xl">Observatoire territorial</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">Cartographier les alertes, documenter la biodiversité et suivre les ressources naturelles et les risques climatiques.</p></div>
          <Link href="/vert/observatoire" className="rounded-xl border border-emerald-200 bg-white px-4 py-3 text-sm font-bold text-emerald-900">← Tableau de bord</Link>
        </div>
        <div className="mt-6 flex flex-wrap gap-2">
          {visibleCommunes.map((c) => <span key={c} className="rounded-full border border-emerald-200 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-900">{c}</span>)}
        </div>
        {error && <p role="alert" className="mt-5 rounded-xl bg-rose-50 p-4 text-sm text-rose-800">{error}</p>}
        {notice && <p role="status" className="mt-5 rounded-xl bg-emerald-100 p-4 text-sm text-emerald-900">{notice}</p>}

        {isGlobal && national && <section className="mt-6 rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><p className="text-xs font-bold uppercase tracking-[.18em] text-emerald-700">Consolidation nationale</p><h2 className="mt-1 text-xl font-extrabold text-slate-950">Observatoire national · résultats vérifiables</h2><p className="mt-1 text-sm text-slate-600">Données consolidées des alertes, relevés, missions, biodiversité, habitats et alertes climatiques.</p></div>
            <span className="rounded-full bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900">Actualisé {new Date(national.generatedAt).toLocaleString('fr-FR')}</span>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {[
              ['Alertes', national.totals.reports?.total, national.totals.reports?.active + ' actives'],
              ['Relevés terrain', national.totals.observations?.total, national.totals.observations?.communes + ' communes'],
              ['Missions validées', national.totals.tasks?.validated, national.totals.tasks?.with_results + ' avec résultats'],
              ['À examiner', national.totals.tasks?.submitted, national.totals.tasks?.in_progress + ' en cours'],
              ['Biodiversité vérifiée', national.totals.biodiversity?.verified, national.totals.biodiversity?.pending + ' à vérifier'],
              ['Alertes climat', national.totals.climate?.active_alerts, national.totals.climate?.covered_communes + ' communes abonnées'],
            ].map(([title, value, detail]) => <article key={title} className="rounded-xl border border-slate-200 bg-slate-50 p-4"><p className="text-xs font-semibold text-slate-600">{title}</p><p className="mt-2 text-2xl font-black text-emerald-800">{fmt(value)}</p><p className="mt-1 text-[11px] text-slate-500">{detail}</p></article>)}
          </div>
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead><tr className="border-b border-slate-200 text-slate-500"><th className="py-3 pr-3">Commune</th><th className="px-2 py-3">Alertes</th><th className="px-2 py-3">Relevés</th><th className="px-2 py-3">Missions</th><th className="px-2 py-3">Biodiversité</th><th className="px-2 py-3">Habitats</th><th className="px-2 py-3">Alertes climat</th></tr></thead>
              <tbody>{national.communes.map((item) => <tr key={item.commune} className="border-b border-slate-100"><td className="py-3 pr-3 font-bold text-slate-800">{item.commune}</td><td className="px-2 py-3">{fmt(item.reports)}</td><td className="px-2 py-3">{fmt(item.observations)}</td><td className="px-2 py-3">{fmt(item.tasks)}</td><td className="px-2 py-3">{fmt(item.biodiversity)}</td><td className="px-2 py-3">{fmt(item.habitats)}</td><td className="px-2 py-3">{fmt(item.climate_alerts)}</td></tr>)}</tbody>
            </table>
            {!national.communes.length && <p className="py-4 text-sm text-slate-500">Aucune donnée enregistrée dans les registres environnementaux pour le moment.</p>}
          </div>
          <p className="mt-3 text-[11px] leading-5 text-slate-500">Les missions comptent les tâches enregistrées ; seules celles marquées « validée » sont comptées comme résultats approuvés. Les observations et espèces en attente de vérification restent identifiées comme telles.</p>
        </section>}
        <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {[
              ['carte','Carte GPS'],
              ['releves','Déchets · Eau · Climat'],
              ...(!isRelay ? [['biodiversite','Espèces'],['habitats','Habitats']] : []),
              ...(!isRelay ? [['rapport','Rapports']] : [])
            ].map(([v,t]) => <button key={v} onClick={() => setTab(v)} className={`rounded-xl px-4 py-3 text-sm font-bold ${tab === v ? 'bg-emerald-800 text-white' : 'border border-slate-200 bg-white text-slate-700'}`}>{t}</button>)}
          </div>
          <div className="flex gap-2">
            {isGlobal ? <select aria-label="Filtrer par commune" className={`${inputClass} min-w-44`} value={filterCommune} onChange={(e) => setFilterCommune(e.target.value)}><option value="">Toutes les communes</option>{communes.map((c) => <option key={c}>{c}</option>)}</select> : <span className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-3 text-sm font-semibold text-emerald-900">Zone : {hasAssignedCommune ? assignedCommune : "Aucune affectation"}</span>}
            <button onClick={load} disabled={busy} className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-bold disabled:opacity-50">{busy ? '…' : 'Actualiser'}</button>
          </div>
        </div>

        {tab === 'carte' && <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
          <div className="mb-4 flex flex-wrap justify-between gap-2"><div><h2 className="text-xl font-extrabold text-slate-950">Carte des alertes géolocalisées</h2><p className="mt-1 text-sm text-slate-600">{alerts.length} alerte(s) avec coordonnées GPS. Sélectionnez un point pour afficher sa fiche.</p></div><span className="rounded-full bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900">OpenStreetMap</span></div>
          <AlertsMap alerts={alerts} />
          <p className="mt-3 text-xs text-slate-500">Les alertes sans coordonnées GPS restent visibles dans le registre général. La carte ne montre pas la position des personnes ayant signalé.</p>
        </section>}

        {tab === 'releves' && <section className="mt-6 grid gap-6 xl:grid-cols-[.85fr_1.15fr]">
          <form onSubmit={saveObservation} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
            <div><h2 className="text-xl font-extrabold">Nouveau relevé environnemental</h2><p className="mt-1 text-sm text-slate-600">Enregistrer une mesure ou une observation de terrain.</p></div>
            <div className="grid gap-3 sm:grid-cols-2">
              {isGlobal ? selectField('Commune', observation.commune, e => setObservation({...observation, commune:e.target.value}), communes.map(c=>[c,c])) : <p className="rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">Commune affectée : {assignedCommune}</p>}
              {selectField('Thématique', observation.theme, e => setObservation({...observation, theme:e.target.value}), themes)}
            </div>
            {field('Indicateur (ex. dépôts sauvages, niveau du puits)', observation.indicator, e=>setObservation({...observation,indicator:e.target.value}), 'text', true)}
            <div className="grid gap-3 sm:grid-cols-2">
              {field('Valeur numérique', observation.value, e=>setObservation({...observation,value:e.target.value}), 'number')}
              {field('Unité (kg, m³, sites…)', observation.unit, e=>setObservation({...observation,unit:e.target.value}))}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {selectField('Niveau de gravité', observation.severity, e=>setObservation({...observation,severity:e.target.value}), [['information','Information'],['faible','Faible'],['moderee','Modérée'],['elevee','Élevée'],['critique','Critique']])}
              {field('Localité', observation.locality, e=>setObservation({...observation,locality:e.target.value}))}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {field('Latitude', observation.latitude, e=>setObservation({...observation,latitude:e.target.value}), 'number')}
              {field('Longitude', observation.longitude, e=>setObservation({...observation,longitude:e.target.value}), 'number')}
            </div>
            {field('Date du relevé', observation.observedAt, e=>setObservation({...observation,observedAt:e.target.value}), 'date')}
            <label className="block text-sm font-semibold text-slate-700">Notes de terrain<textarea className={`${inputClass} mt-1`} rows={3} value={observation.notes} onChange={e=>setObservation({...observation,notes:e.target.value})}/></label>
            <button disabled={busy} className="w-full rounded-xl bg-emerald-800 px-5 py-3 font-bold text-white disabled:opacity-50">{busy ? 'Enregistrement…' : 'Enregistrer le relevé'}</button>
          </form>
          <div className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="text-xl font-extrabold">Registre des relevés</h2><div className="mt-4 space-y-3">{observations.map(o=><article key={o.id} className="rounded-xl border border-slate-200 p-4"><div className="flex flex-wrap justify-between gap-2"><strong>{o.indicator}</strong><span className="rounded-full bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-900">{themes.find(x=>x[0]===o.theme)?.[1]}</span></div><p className="mt-1 text-sm text-slate-600">{o.commune} · {o.locality || 'Localité non précisée'} · {o.observed_at}</p><p className="mt-2 text-lg font-black text-emerald-800">{o.value ?? '—'} {o.unit || ''}</p><p className="text-xs text-slate-500">Gravité : {o.severity} · {o.notes || 'Aucune note'}</p></article>)}{!observations.length && <p className="text-sm text-slate-500">Aucun relevé enregistré.</p>}</div></div>
        </section>}

        {tab === 'biodiversite' && <section className="mt-6 grid gap-6 xl:grid-cols-[.85fr_1.15fr]">
          {canWriteEcology && <form onSubmit={saveSpecies} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
            <div><h2 className="text-xl font-extrabold">Ajouter une observation de la nature</h2><p className="mt-1 text-sm text-slate-600">Chaque observation sera vérifiée par un responsable avant d’être considérée comme confirmée.</p></div>
            <div className="grid gap-3 sm:grid-cols-2">
              {isGlobal ? selectField('Commune', record.commune, e=>setRecord({...record,commune:e.target.value}), communes.map(c=>[c,c])) : <p className="rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">Commune affectée : {assignedCommune}</p>}
              {selectField('Groupe', record.taxon, e=>setRecord({...record,taxon:e.target.value}), taxa)}
            </div>
            {field('Nom courant de l’espèce', record.speciesName, e=>setRecord({...record,speciesName:e.target.value}), 'text', true)}
            {field('Nom scientifique (facultatif)', record.scientificName, e=>setRecord({...record,scientificName:e.target.value}))}
            {field('Habitat observé', record.habitat, e=>setRecord({...record,habitat:e.target.value}), 'text', true)}
            <div className="grid gap-3 sm:grid-cols-2">
              {field('Localité', record.locality, e=>setRecord({...record,locality:e.target.value}))}
              {field('État de conservation (si vous le connaissez)', record.conservationStatus, e=>setRecord({...record,conservationStatus:e.target.value}))}
            </div>
            {field('Nombre approximatif observé', record.abundance, e=>setRecord({...record,abundance:e.target.value}))}
            <label className="block text-sm font-semibold text-slate-700">Menaces<textarea className={`${inputClass} mt-1`} rows={2} value={record.threats} onChange={e=>setRecord({...record,threats:e.target.value})}/></label>
            <label className="block text-sm font-semibold text-slate-700">Notes<textarea className={`${inputClass} mt-1`} rows={2} value={record.notes} onChange={e=>setRecord({...record,notes:e.target.value})}/></label>
            <div className="grid gap-3 sm:grid-cols-2">
              {field('Latitude', record.latitude, e=>setRecord({...record,latitude:e.target.value}), 'number')}
              {field('Longitude', record.longitude, e=>setRecord({...record,longitude:e.target.value}), 'number')}
            </div>
            {field('Date d’observation', record.observedAt, e=>setRecord({...record,observedAt:e.target.value}), 'date')}
            <button disabled={busy} className="w-full rounded-xl bg-emerald-800 px-5 py-3 font-bold text-white disabled:opacity-50">{busy ? 'Enregistrement…' : 'Ajouter au registre'}</button>
          </form>}
          <div className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="text-xl font-extrabold">Liste des espèces observées</h2><div className="mt-4 space-y-3">{species.map(s=><article key={s.id} className="rounded-xl border border-slate-200 p-4"><div className="flex flex-wrap items-start justify-between gap-2"><div><strong>{s.species_name}</strong>{s.scientific_name && <p className="text-sm italic text-slate-500">{s.scientific_name}</p>}</div><span className="rounded-full bg-amber-50 px-2 py-1 text-xs font-bold text-amber-900">{s.verification_status === 'verifie' ? 'Vérifié' : s.verification_status === 'rejete' ? 'Rejeté' : 'À vérifier'}</span></div><p className="mt-2 text-sm text-slate-600">{s.commune} · {s.locality || 'Localité non précisée'} · {s.habitat}</p><p className="mt-1 text-xs text-slate-500">{taxa.find(x=>x[0]===s.taxon)?.[1]} · {s.observed_at} · {s.conservation_status || 'Statut de conservation non renseigné'}</p><p className="mt-2 text-sm text-slate-700">{s.threats || s.notes || 'Aucune note de terrain.'}</p>{canVerifyEcology && <div className="mt-3 flex flex-wrap gap-2"><button onClick={()=>verify(s.id,'verifie')} className="rounded-lg bg-emerald-100 px-3 py-2 text-xs font-bold text-emerald-900">Valider</button><button onClick={()=>verify(s.id,'a_verifier')} className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700">À vérifier</button><button onClick={()=>verify(s.id,'rejete')} className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800">Rejeter</button></div>}</article>)}{!species.length && <p className="text-sm text-slate-500">Aucune observation documentée.</p>}</div></div>
        </section>}


        {tab === 'habitats' && <section className="mt-6 grid gap-6 xl:grid-cols-[.85fr_1.15fr]">
          {canWriteEcology && <form onSubmit={saveHabitat} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
            <div><h2 className="text-xl font-extrabold">Ajouter un site naturel</h2><p className="mt-1 text-sm text-slate-600">Exemples : mangrove, forêt, bolong, zone humide, vallée rizicole ou savane.</p></div>
            <div className="grid gap-3 sm:grid-cols-2">
              {isGlobal ? selectField('Commune', habitatForm.commune, e=>setHabitatForm({...habitatForm,commune:e.target.value}), communes.map(c=>[c,c])) : <p className="rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">Commune affectée : {assignedCommune}</p>}
              {selectField('État du milieu naturel', habitatForm.ecologicalState, e=>setHabitatForm({...habitatForm,ecologicalState:e.target.value}), [['non_evalue','Non évalué'],['bon','Bon'],['degrade','Dégradé'],['tres_degrade','Très dégradé']])}
            </div>
            {field('Nom de l’habitat / du site', habitatForm.habitatName, e=>setHabitatForm({...habitatForm,habitatName:e.target.value}), 'text', true)}
            {field('Type d’habitat', habitatForm.habitatType, e=>setHabitatForm({...habitatForm,habitatType:e.target.value}), 'text', true)}
            <div className="grid gap-3 sm:grid-cols-2">
              {field('Localité', habitatForm.locality, e=>setHabitatForm({...habitatForm,locality:e.target.value}))}
              {field('Superficie estimée', habitatForm.areaEstimate, e=>setHabitatForm({...habitatForm,areaEstimate:e.target.value}), 'number')}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {field('Unité (ha, m²…)', habitatForm.areaUnit, e=>setHabitatForm({...habitatForm,areaUnit:e.target.value}))}
              {field('Date d’observation', habitatForm.observedAt, e=>setHabitatForm({...habitatForm,observedAt:e.target.value}), 'date')}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {field('Latitude', habitatForm.latitude, e=>setHabitatForm({...habitatForm,latitude:e.target.value}), 'number')}
              {field('Longitude', habitatForm.longitude, e=>setHabitatForm({...habitatForm,longitude:e.target.value}), 'number')}
            </div>
            <label className="block text-sm font-semibold text-slate-700">Menaces<textarea className={`${inputClass} mt-1`} rows={2} value={habitatForm.threats} onChange={e=>setHabitatForm({...habitatForm,threats:e.target.value})}/></label>
            <label className="block text-sm font-semibold text-slate-700">Notes de terrain<textarea className={`${inputClass} mt-1`} rows={2} value={habitatForm.notes} onChange={e=>setHabitatForm({...habitatForm,notes:e.target.value})}/></label>
            <button disabled={busy} className="w-full rounded-xl bg-emerald-800 px-5 py-3 font-bold text-white disabled:opacity-50">{busy ? 'Enregistrement…' : 'Ajouter l’habitat'}</button>
          </form>}
          <div className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="text-xl font-extrabold">Liste des sites naturels</h2><div className="mt-4 space-y-3">{habitats.map(h=><article key={h.id} className="rounded-xl border border-slate-200 p-4"><div className="flex flex-wrap justify-between gap-2"><strong>{h.habitat_name}</strong><span className="rounded-full bg-amber-50 px-2 py-1 text-xs font-bold text-amber-900">{h.ecological_state.replaceAll('_',' ')}</span></div><p className="mt-1 text-sm text-slate-600">{h.commune} · {h.locality || 'Localité non précisée'} · {h.habitat_type}</p><p className="mt-1 text-xs text-slate-500">{h.area_estimate ? `${h.area_estimate} ${h.area_unit || ''}` : 'Superficie non estimée'} · {h.observed_at} · {h.verification_status === 'verifie' ? 'Vérifié' : 'À vérifier'}</p><p className="mt-2 text-sm text-slate-700">{h.threats || h.notes || 'Aucune menace documentée.'}</p>{canVerifyEcology && <div className="mt-3 flex flex-wrap gap-2"><button onClick={()=>verifyHabitat(h.id,'verifie')} className="rounded-lg bg-emerald-100 px-3 py-2 text-xs font-bold text-emerald-900">Valider</button><button onClick={()=>verifyHabitat(h.id,'a_verifier')} className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700">À vérifier</button><button onClick={()=>verifyHabitat(h.id,'rejete')} className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800">Rejeter</button></div>}</article>)}{!habitats.length && <p className="text-sm text-slate-500">Aucun habitat documenté.</p>}</div></div>
        </section>}

        {tab === 'rapport' && <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-emerald-700">Synthèse territoriale</p><h2 className="mt-1 text-2xl font-black">Rapport périodique Signal-Moi Vert</h2><p className="mt-2 text-sm text-slate-600">Les chiffres reflètent uniquement les observations effectivement enregistrées.</p></div><button onClick={()=>window.print()} className="rounded-xl bg-emerald-800 px-4 py-3 text-sm font-bold text-white print:hidden">Imprimer / Exporter PDF</button></div>
          <div className="my-5 grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-emerald-50 p-4"><p className="text-xs font-semibold text-emerald-900">Alertes sur la période</p><p className="mt-1 text-3xl font-black text-emerald-900">{fmt(report?.alerts?.total)}</p></div>
            <div className="rounded-xl bg-amber-50 p-4"><p className="text-xs font-semibold text-amber-900">Alertes actives</p><p className="mt-1 text-3xl font-black text-amber-900">{fmt(report?.alerts?.active)}</p></div>
            <div className="rounded-xl bg-sky-50 p-4"><p className="text-xs font-semibold text-sky-900">Espèces documentées</p><p className="mt-1 text-3xl font-black text-sky-900">{fmt(report?.biodiversity?.species)}</p></div>
          </div>
          <div className="mb-5 grid gap-3 sm:grid-cols-3 print:hidden">
            {field('Du', period.from, e=>setPeriod({...period,from:e.target.value}), 'date')}
            {field('Au', period.to, e=>setPeriod({...period,to:e.target.value}), 'date')}
            <button onClick={generateReport} disabled={busy} className="self-end rounded-xl border border-emerald-300 px-4 py-3 text-sm font-bold text-emerald-900">Actualiser la période</button>
          </div>
          <h3 className="text-lg font-extrabold">Situation par commune</h3><div className="mt-3 overflow-x-auto"><table className="w-full min-w-[480px] text-left text-sm"><thead><tr className="border-b text-slate-500"><th className="py-2">Commune</th><th>Alertes</th><th>Actives</th><th>Relevés</th><th>Espèces</th><th>Habitats</th></tr></thead><tbody>{(report?.communes || []).map(c=><tr key={c.commune} className="border-b border-slate-100"><td className="py-3 font-semibold">{c.commune}</td><td>{fmt(c.alerts)}</td><td>{fmt(c.active)}</td><td>{fmt(c.observations)}</td><td>{fmt(c.species)}</td><td>{fmt(c.habitats)}</td></tr>)}</tbody></table></div>
          <h3 className="mt-6 text-lg font-extrabold">Indicateurs de suivi</h3><div className="mt-3 overflow-x-auto"><table className="w-full min-w-[540px] text-left text-sm"><thead><tr className="border-b text-slate-500"><th className="py-2">Thème</th><th>Indicateur</th><th>Relevés</th><th>Moyenne</th><th>Unité</th></tr></thead><tbody>{(report?.observations || []).map((o,i)=><tr key={i} className="border-b border-slate-100"><td className="py-3">{o.theme}</td><td className="font-semibold">{o.indicator}</td><td>{fmt(o.records)}</td><td>{o.average_value ?? '—'}</td><td>{o.unit || '—'}</td></tr>)}</tbody></table></div>
          <p className="mt-6 text-xs text-slate-500">À compléter avant diffusion : validation des données de terrain, période couverte, nom du responsable et visa des collectivités ou services techniques concernés.</p>
        </section>}
      </div>
    </main>
  </>
}
