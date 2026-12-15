import { useCallback, useEffect, useMemo, useState } from 'react'
import Head from 'next/head'
import Link from 'next/link'
import { useAuth } from '../../context/AuthContext'
import { API_BASE } from '../../config/api'

const ROLE_LABELS = {
  relais_vert: 'Relais Vert',
  coordinateur_vert: 'Coordinateur Vert',
  environnementaliste: 'Environnementaliste',
  environnement: 'Responsable national environnemental',
  admin: 'Administration nationale',
  administrateur: 'Administration nationale',
}
const THEMES = [['dechets', 'Déchets'], ['eau', 'Eau'], ['climat', 'Risques climatiques']]
const SEVERITIES = [['information', 'Information'], ['faible', 'Faible'], ['moderee', 'Modérée'], ['elevee', 'Élevée'], ['critique', 'Critique']]
const inputClass = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100'
const fmt = (value) => new Intl.NumberFormat('fr-FR').format(Number(value || 0))

export default function SignalMoiVertWorkspace() {
  const { user, loading: authLoading } = useAuth()
  const token = typeof window !== 'undefined' ? window.localStorage.getItem('token') : null
  const headers = useMemo(() => token ? { Authorization: `Bearer ${token}` } : {}, [token])
  const role = String(user?.role || '').trim().toLowerCase()
  const isRelay = role === 'relais_vert'
  const isCoordinator = role === 'coordinateur_vert'
  const isFieldExpert = role === 'environnementaliste'
  const isNational = ['admin', 'administrateur', 'environnement'].includes(role)
  const assignedCommune = String(user?.quartier || '').trim()
  const hasCommune = assignedCommune && !['non renseigne', 'non renseigné', '-', '—', 'aucun'].includes(assignedCommune.toLowerCase())
  const [observations, setObservations] = useState([])
  const [alerts, setAlerts] = useState([])
  const [team, setTeam] = useState([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [gpsLoading, setGpsLoading] = useState(false)
  const [gpsAccuracy, setGpsAccuracy] = useState(null)
  const [form, setForm] = useState({
    commune: hasCommune ? assignedCommune : '',
    locality: '',
    theme: 'dechets',
    indicator: '',
    value: '',
    unit: '',
    severity: 'moderee',
    notes: '',
    latitude: '',
    longitude: '',
    observedAt: new Date().toISOString().slice(0, 10),
  })

  useEffect(() => {
    if (hasCommune) setForm((current) => ({ ...current, commune: assignedCommune }))
  }, [assignedCommune, hasCommune])

  const load = useCallback(async () => {
    if (!token || !user || !['relais_vert', 'coordinateur_vert', 'environnementaliste', 'environnement', 'admin', 'administrateur'].includes(role)) return
    setLoading(true)
    setError('')
    try {
      const requests = [
        fetch(`${API_BASE}/api/environmental/observations?limit=100`, { headers }),
        fetch(`${API_BASE}/api/environmental/map/alerts`, { headers }),
      ]
      if (isCoordinator || isNational) requests.push(fetch(`${API_BASE}/api/environmental/team`, { headers }))
      const results = await Promise.all(requests)
      const payloads = await Promise.all(results.map(async (response) => {
        let data = {}
        try { data = await response.json() } catch { data = {} }
        if (!response.ok) throw new Error(data.error || `Erreur serveur (HTTP ${response.status}).`)
        return data
      }))
      setObservations(payloads[0].observations || [])
      setAlerts(payloads[1].alerts || [])
      setTeam((isCoordinator || isNational) ? payloads[2]?.team || [] : [])
    } catch (err) {
      setError(err.message || 'Impossible de charger votre espace.')
    } finally {
      setLoading(false)
    }
  }, [token, user, role, headers, isCoordinator, isNational])

  useEffect(() => { load() }, [load])

  const captureGps = () => {
    if (!navigator.geolocation) {
      setError('La géolocalisation n’est pas disponible sur cet appareil.')
      return
    }
    setGpsLoading(true)
    setError('')
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setForm((current) => ({
          ...current,
          latitude: String(coords.latitude),
          longitude: String(coords.longitude),
        }))
        setGpsAccuracy(Math.round(coords.accuracy))
        setNotice('Position GPS récupérée. Vérifiez qu’elle correspond bien au lieu observé avant de transmettre.')
        setGpsLoading(false)
      },
      (geoError) => {
        setError(geoError.code === 1
          ? 'Autorisez la localisation dans les réglages du téléphone, puis réessayez.'
          : 'Position GPS non récupérée. Vérifiez le signal GPS et réessayez, ou saisissez les coordonnées manuellement.')
        setGpsLoading(false)
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }
    )
  }

  const submitObservation = async (event) => {
    event.preventDefault()
    const hasLatitude = form.latitude !== ''
    const hasLongitude = form.longitude !== ''
    if (hasLatitude !== hasLongitude) {
      setError('Renseignez les deux coordonnées GPS, ou laissez les deux champs vides.')
      return
    }
    if (hasLatitude && (!Number.isFinite(Number(form.latitude)) || Number(form.latitude) < -90 || Number(form.latitude) > 90 ||
      !Number.isFinite(Number(form.longitude)) || Number(form.longitude) < -180 || Number(form.longitude) > 180)) {
      setError('Les coordonnées GPS ne sont pas valides. Vérifiez la latitude et la longitude.')
      return
    }
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const response = await fetch(`${API_BASE}/api/environmental/observations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          ...form,
          value: form.value === '' ? null : Number(form.value),
          latitude: form.latitude === '' ? null : Number(form.latitude),
          longitude: form.longitude === '' ? null : Number(form.longitude),
        }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Enregistrement du relevé impossible.')
      setNotice('Votre relevé de terrain a été enregistré.')
      setForm((current) => ({ ...current, locality: '', indicator: '', value: '', unit: '', notes: '', latitude: '', longitude: '' }))
      await load()
    } catch (err) {
      setError(err.message || 'Enregistrement impossible.')
    } finally {
      setSaving(false)
    }
  }

  if (authLoading) return <main className="min-h-screen bg-emerald-50 p-8 text-slate-600">Chargement de votre espace…</main>
  if (!user) return <main className="min-h-screen bg-emerald-50 p-8"><h1 className="text-2xl font-bold text-slate-900">Connexion requise</h1><Link href="/login" className="mt-3 inline-block font-bold text-emerald-800 underline">Se connecter</Link></main>
  if (!ROLE_LABELS[role]) return <main className="min-h-screen bg-emerald-50 p-8"><h1 className="text-2xl font-bold text-slate-900">Accès réservé</h1><p className="mt-2 text-slate-700">Cet espace est réservé aux comptes Signal-Moi Vert habilités.</p><Link href="/vert" className="mt-3 inline-block font-bold text-emerald-800 underline">Retour à Signal-Moi Vert</Link></main>

  return <>
    <Head><title>{ROLE_LABELS[role]} | Signal-Moi Vert</title><meta name="description" content="Espace professionnel de veille et de suivi environnemental Signal-Moi Vert." /></Head>
    <main className="min-h-screen bg-[#f1f7f3] px-4 pb-16 pt-28 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <header className="overflow-hidden rounded-[2rem] bg-[#07372e] p-6 text-white shadow-xl sm:p-9">
          <div className="flex flex-wrap items-start justify-between gap-5">
            <div>
              <p className="text-xs font-bold uppercase tracking-[.2em] text-emerald-300">Observatoire national · Signal-Moi Vert</p>
              <h1 className="mt-3 text-3xl font-black sm:text-4xl">Bonjour {user.prenom || ''}</h1>
              <p className="mt-2 text-lg font-semibold text-emerald-100">{ROLE_LABELS[role]}</p>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-emerald-50/80">
                {isRelay ? 'Votre espace de terrain : documentez les constats, transmettez vos relevés et suivez les informations de votre zone.' :
                  isCoordinator ? 'Coordonnez les relais de votre territoire, consultez les remontées et assurez le suivi opérationnel.' :
                  isFieldExpert ? 'Exploitez les observations, documentez la biodiversité et contribuez à la vérification des informations.' :
                  'Supervisez les données environnementales, les équipes territoriales et les indicateurs consolidés.'}
              </p>
            </div>
            <span className="rounded-full border border-emerald-300/30 bg-emerald-300/10 px-4 py-2 text-sm font-bold text-emerald-100">{hasCommune ? assignedCommune : isNational ? 'Périmètre national' : 'Affectation à définir'}</span>
          </div>
        </header>

        {error && <div role="alert" className="mt-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>}
        {notice && <div role="status" className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">{notice}</div>}
        {!isNational && !hasCommune && <div className="mt-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"><strong>Aucune zone d’affectation n’est renseignée.</strong> Votre administrateur doit associer votre compte à une commune ou une zone avant toute opération de terrain.</div>}

        <section className="mt-7 grid gap-4 sm:grid-cols-3">
          {[
            { label: isRelay ? 'Mes relevés transmis' : 'Relevés consultables', value: observations.length, icon: '📝' },
            { label: 'Alertes géolocalisées', value: alerts.length, icon: '📍' },
            { label: 'Agents dans mon périmètre', value: (isCoordinator || isNational) ? team.length : '—', icon: '👥' },
          ].map((item) => <article key={item.label} className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm"><div className="flex items-center justify-between text-sm font-semibold text-slate-600"><span>{item.label}</span><span className="text-2xl">{item.icon}</span></div><p className="mt-3 text-3xl font-black text-emerald-800">{fmt(item.value)}</p></article>)}
        </section>

        <section className="mt-7 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <Link href="/vert/operations" className="rounded-2xl border border-sky-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-md"><p className="text-xs font-bold uppercase tracking-wider text-sky-700">Coordination & prévention</p><h2 className="mt-2 text-lg font-extrabold text-slate-950">Missions et alertes climatiques ↗</h2><p className="mt-2 text-sm leading-6 text-slate-600">Attribuer et suivre les tâches, soumettre les résultats et activer les notifications météo de votre commune.</p></Link>
          <Link href="/vert/observatoire-territoire" className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-md"><p className="text-xs font-bold uppercase tracking-wider text-emerald-700">Cartographie</p><h2 className="mt-2 text-lg font-extrabold text-slate-950">Observations et territoire ↗</h2><p className="mt-2 text-sm leading-6 text-slate-600">Consulter les alertes localisées, les relevés et les ressources territoriales selon vos droits.</p></Link>
          {(isCoordinator || isNational) && <Link href="/vert/observatoire" className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-md"><p className="text-xs font-bold uppercase tracking-wider text-emerald-700">Pilotage</p><h2 className="mt-2 text-lg font-extrabold text-slate-950">Suivi des alertes ↗</h2><p className="mt-2 text-sm leading-6 text-slate-600">Consulter les signalements, suivre leur traitement et coordonner les équipes.</p></Link>}
          {(isFieldExpert || isNational) && <Link href="/vert/observatoire-territoire" className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-md"><p className="text-xs font-bold uppercase tracking-wider text-emerald-700">Expertise</p><h2 className="mt-2 text-lg font-extrabold text-slate-950">Biodiversité et habitats ↗</h2><p className="mt-2 text-sm leading-6 text-slate-600">Documenter les espèces et les habitats et vérifier les observations.</p></Link>}
          {isNational && <Link href="/admin/dashboard" className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-md"><p className="text-xs font-bold uppercase tracking-wider text-emerald-700">Administration</p><h2 className="mt-2 text-lg font-extrabold text-slate-950">Gestion des comptes ↗</h2><p className="mt-2 text-sm leading-6 text-slate-600">Attribuer les rôles professionnels et les zones d’affectation aux agents.</p></Link>}
        </section>

        {(isRelay || isCoordinator || isFieldExpert) && <section className="mt-8 rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm sm:p-7">
          <div><p className="text-xs font-bold uppercase tracking-[.18em] text-emerald-700">Collecte terrain</p><h2 className="mt-2 text-2xl font-extrabold text-slate-950">Enregistrer un relevé environnemental</h2><p className="mt-2 text-sm leading-6 text-slate-600">Chaque relevé est associé à votre compte et à votre zone d’affectation. Les coordonnées GPS sont facultatives.</p></div>
          <form onSubmit={submitObservation} className="mt-6 grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-semibold text-slate-700">Commune ou zone<input className={inputClass + ' mt-1'} required value={form.commune} readOnly={!isNational} onChange={(e) => setForm((v) => ({ ...v, commune: e.target.value }))} placeholder="Commune affectée" /></label>
            <label className="text-sm font-semibold text-slate-700">Localité / quartier<input className={inputClass + ' mt-1'} value={form.locality} onChange={(e) => setForm((v) => ({ ...v, locality: e.target.value }))} placeholder="Village, quartier, site" /></label>
            <label className="text-sm font-semibold text-slate-700">Thème<select className={inputClass + ' mt-1'} value={form.theme} onChange={(e) => setForm((v) => ({ ...v, theme: e.target.value }))}>{THEMES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <label className="text-sm font-semibold text-slate-700">Indicateur observé<input className={inputClass + ' mt-1'} required maxLength={80} value={form.indicator} onChange={(e) => setForm((v) => ({ ...v, indicator: e.target.value }))} placeholder="Ex. Nombre de dépôts sauvages" /></label>
            <label className="text-sm font-semibold text-slate-700">Valeur mesurée (facultatif)<input className={inputClass + ' mt-1'} type="number" step="any" value={form.value} onChange={(e) => setForm((v) => ({ ...v, value: e.target.value }))} placeholder="Ex. 3" /></label>
            <label className="text-sm font-semibold text-slate-700">Unité<input className={inputClass + ' mt-1'} maxLength={40} value={form.unit} onChange={(e) => setForm((v) => ({ ...v, unit: e.target.value }))} placeholder="sites, kg, mètres…" /></label>
            <label className="text-sm font-semibold text-slate-700">Niveau de gravité<select className={inputClass + ' mt-1'} value={form.severity} onChange={(e) => setForm((v) => ({ ...v, severity: e.target.value }))}>{SEVERITIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <label className="text-sm font-semibold text-slate-700">Date du constat<input className={inputClass + ' mt-1'} type="date" value={form.observedAt} onChange={(e) => setForm((v) => ({ ...v, observedAt: e.target.value }))} /></label>
            <div className="sm:col-span-2 rounded-2xl border border-sky-200 bg-sky-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div><p className="text-sm font-bold text-sky-950">Localiser le constat (facultatif)</p><p className="mt-1 text-xs leading-5 text-sky-900">Sur place, récupérez votre position GPS. Vérifiez toujours qu’elle correspond au lieu observé.</p></div>
                <button type="button" onClick={captureGps} disabled={gpsLoading} className="rounded-xl bg-sky-800 px-4 py-2.5 text-sm font-bold text-white hover:bg-sky-900 disabled:opacity-50">{gpsLoading ? 'Localisation…' : 'Utiliser ma position GPS'}</button>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-semibold text-slate-700">Latitude<input aria-label="Latitude GPS du constat" className={inputClass + ' mt-1'} type="number" min="-90" max="90" step="any" value={form.latitude} onChange={(e) => { setGpsAccuracy(null); setForm((v) => ({ ...v, latitude: e.target.value })) }} placeholder="Facultatif" /></label>
                <label className="text-sm font-semibold text-slate-700">Longitude<input aria-label="Longitude GPS du constat" className={inputClass + ' mt-1'} type="number" min="-180" max="180" step="any" value={form.longitude} onChange={(e) => { setGpsAccuracy(null); setForm((v) => ({ ...v, longitude: e.target.value })) }} placeholder="Facultatif" /></label>
              </div>
              {gpsAccuracy !== null && <p className="mt-2 text-xs font-semibold text-sky-900">Précision annoncée par l’appareil : environ {gpsAccuracy} m. Cette valeur peut varier selon le téléphone et le lieu.</p>}
            </div>
            <label className="text-sm font-semibold text-slate-700 sm:col-span-2">Notes et détails<textarea className={inputClass + ' mt-1 min-h-24'} maxLength={3000} value={form.notes} onChange={(e) => setForm((v) => ({ ...v, notes: e.target.value }))} placeholder="Décrire le constat, les risques et les éléments utiles…" /></label>
            <div className="sm:col-span-2"><button type="submit" disabled={saving || (!isNational && !hasCommune)} className="rounded-xl bg-emerald-800 px-6 py-3 font-bold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50">{saving ? 'Enregistrement…' : 'Transmettre le relevé'}</button></div>
          </form>
        </section>}

        {(isCoordinator || isNational) && <section className="mt-8 rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm sm:p-7"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wider text-emerald-700">Réseau opérationnel</p><h2 className="mt-1 text-xl font-extrabold text-slate-950">Relais et agents actifs</h2></div><span className="rounded-full bg-emerald-50 px-3 py-1 text-sm font-bold text-emerald-800">{team.length} compte(s)</span></div><div className="mt-4 overflow-x-auto"><table className="w-full min-w-[520px] text-left text-sm"><thead><tr className="border-b text-slate-500"><th className="py-3 pr-3">Agent</th><th className="py-3 pr-3">Fonction</th><th className="py-3 pr-3">Zone</th><th className="py-3">État</th></tr></thead><tbody>{team.map((agent) => <tr key={agent.id} className="border-b border-slate-100"><td className="py-3 pr-3 font-semibold text-slate-900">{agent.prenom} {agent.nom}</td><td className="py-3 pr-3 text-slate-700">{ROLE_LABELS[agent.role] || agent.role}</td><td className="py-3 pr-3 text-slate-700">{agent.quartier || 'Non affecté'}</td><td className="py-3"><span className={agent.is_active ? 'text-emerald-700' : 'text-rose-700'}>{agent.is_active ? 'Actif' : 'Inactif'}</span></td></tr>)}{team.length === 0 && <tr><td colSpan="4" className="py-6 text-center text-slate-500">Aucun agent actif dans ce périmètre.</td></tr>}</tbody></table></div></section>}

        <section className="mt-8 rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wider text-emerald-700">Historique</p><h2 className="mt-1 text-xl font-extrabold text-slate-950">{isRelay ? 'Mes derniers relevés' : 'Derniers relevés du territoire'}</h2></div><button type="button" onClick={load} disabled={loading} className="rounded-xl border border-emerald-200 px-4 py-2 text-sm font-bold text-emerald-900">{loading ? 'Actualisation…' : 'Actualiser'}</button></div>
          <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm"><thead><tr className="border-b text-slate-500"><th className="py-3 pr-3">Date</th><th className="py-3 pr-3">Commune</th><th className="py-3 pr-3">Thème</th><th className="py-3 pr-3">Indicateur</th><th className="py-3">Valeur</th></tr></thead><tbody>{observations.map((item) => <tr key={item.id} className="border-b border-slate-100"><td className="py-3 pr-3 text-slate-600">{item.observed_at ? new Date(item.observed_at).toLocaleDateString('fr-FR') : '—'}</td><td className="py-3 pr-3 text-slate-700">{item.commune}</td><td className="py-3 pr-3 text-slate-700">{THEMES.find(([key]) => key === item.theme)?.[1] || item.theme}</td><td className="py-3 pr-3 font-semibold text-slate-900">{item.indicator}</td><td className="py-3 text-slate-700">{item.value ?? '—'} {item.unit || ''}</td></tr>)}{observations.length === 0 && <tr><td colSpan="5" className="py-6 text-center text-slate-500">{loading ? 'Chargement des relevés…' : 'Aucun relevé pour le moment.'}</td></tr>}</tbody></table></div>
        </section>
      </div>
    </main>
  </>
}
