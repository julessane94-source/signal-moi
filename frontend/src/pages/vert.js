import { useCallback, useEffect, useMemo, useState } from 'react'
import Head from 'next/head'
import Link from 'next/link'
import { useAuth } from '../context/AuthContext'
import { API_BASE } from '../config/api'

const categories = [
  { value: 'dechets', label: 'Déchets', icon: '♻️', help: 'Dépôts sauvages, collecte ou brûlage' },
  { value: 'eau', label: 'Eau', icon: '💧', help: 'Pollution, accès ou qualité de l’eau' },
  { value: 'biodiversite', label: 'Biodiversité', icon: '🦋', help: 'Faune, flore et habitats naturels' },
  { value: 'foret', label: 'Forêt', icon: '🌳', help: 'Déboisement et dégradation forestière' },
  { value: 'pollution', label: 'Pollution', icon: '🏭', help: 'Air, sols, nuisances et rejets' },
  { value: 'erosion', label: 'Érosion', icon: '🌊', help: 'Érosion des sols et des berges' },
  { value: 'climat', label: 'Climat', icon: '☀️', help: 'Impacts et risques climatiques' },
  { value: 'autre', label: 'Autre', icon: '📍', help: 'Autre préoccupation environnementale' },
]
const statusLabels = {
  nouveau: 'Nouveau', en_verification: 'En vérification', confirme: 'Confirmé',
  transmis: 'Transmis', en_cours: 'En cours', resolu: 'Résolu', rejete: 'Rejeté',
}
const emptyForm = { title: '', description: '', category: 'dechets', commune: 'Sédhiou', locality: '', latitude: '', longitude: '' }

export default function SignalMoiVertPage() {
  const { user, loading: authLoading } = useAuth()
  const [form, setForm] = useState(emptyForm)
  const [reports, setReports] = useState([])
  const [loadingReports, setLoadingReports] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [locationMessage, setLocationMessage] = useState('')
  const [showSupportPrompt, setShowSupportPrompt] = useState(false)

  const token = typeof window !== 'undefined' ? window.localStorage.getItem('token') : null
  const headers = useMemo(() => token ? { Authorization: `Bearer ${token}` } : {}, [token])

  const loadReports = useCallback(async () => {
    if (!user || !token) return
    setLoadingReports(true)
    try {
      const response = await fetch(`${API_BASE}/api/environmental/reports?limit=50`, { headers })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Chargement des signalements impossible.')
      setReports(Array.isArray(data.reports) ? data.reports : [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoadingReports(false)
    }
  }, [user, token, headers])

  useEffect(() => { loadReports() }, [loadReports])

  const updateField = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }))

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      setLocationMessage('La géolocalisation n’est pas disponible sur cet appareil.')
      return
    }
    setLocationMessage('Recherche de votre position…')
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setForm((current) => ({ ...current, latitude: coords.latitude.toFixed(6), longitude: coords.longitude.toFixed(6) }))
        setLocationMessage('Position ajoutée. Elle sera jointe à ce signalement.')
      },
      () => setLocationMessage('Position indisponible. Vous pouvez envoyer le signalement sans GPS.'),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 300000 }
    )
  }

  const submitReport = async (event) => {
    event.preventDefault()
    setError('')
    setMessage('')
    if (!token) {
      setError('Votre session a expiré. Connectez-vous pour envoyer un signalement.')
      return
    }
    setSubmitting(true)
    try {
      const response = await fetch(`${API_BASE}/api/environmental/reports`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          ...form,
          latitude: form.latitude === '' ? null : Number(form.latitude),
          longitude: form.longitude === '' ? null : Number(form.longitude),
          clientRequestId: window.crypto?.randomUUID ? window.crypto.randomUUID() : null,
        }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Envoi impossible.')
      setMessage('Votre alerte environnementale a bien été enregistrée.')
      setForm(emptyForm)
      await loadReports()
      setShowSupportPrompt(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  const counts = useMemo(() => ({
    total: reports.length,
    active: reports.filter((item) => !['resolu', 'rejete'].includes(item.status)).length,
    resolved: reports.filter((item) => item.status === 'resolu').length,
  }), [reports])

  return (
    <>
      <Head>
        <title>Signal-Moi Vert | Veille environnementale citoyenne</title>
        <meta name="description" content="Signaler et suivre les préoccupations environnementales à Sédhiou avec Signal-Moi Vert." />
      </Head>
      <main className="vert-page min-h-screen overflow-hidden bg-slate-50 pb-16 pt-24">
        <section className="relative isolate overflow-hidden bg-[#062b25] text-white">
          <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_80%_15%,rgba(52,211,153,.25),transparent_35%),radial-gradient(ellipse_at_5%_90%,rgba(20,184,166,.18),transparent_35%)]" />
          <div className="pointer-events-none absolute -right-16 top-12 -z-10 h-80 w-80 rounded-full border border-emerald-300/10" />
          <div className="pointer-events-none absolute -right-4 top-24 -z-10 h-56 w-56 rounded-full border border-emerald-300/10" />
          <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1.2fr_.8fr] lg:px-8 lg:py-24">
            <div className="relative z-10">
            <p className="inline-flex items-center gap-2 rounded-full border border-emerald-200/20 bg-emerald-200/10 px-4 py-2 text-[11px] font-extrabold uppercase tracking-[0.2em] text-emerald-200"><span className="h-2 w-2 rounded-full bg-emerald-300 shadow-[0_0_0_5px_rgba(110,231,183,.12)]" /> La dimension environnementale de Signal-Moi</p>
            <h1 className="mt-6 max-w-3xl text-4xl font-black leading-[1.04] tracking-[-.04em] sm:text-5xl lg:text-6xl">Protégeons notre environnement, <span className="text-emerald-300">ensemble.</span></h1>
            <p className="mt-6 max-w-2xl text-base leading-8 text-emerald-50/85 sm:text-lg">Une plateforme citoyenne pour observer les changements, documenter les réalités du terrain et mobiliser les communautés autour de territoires plus propres, plus vivants et plus résilients.</p>
            <div className="mt-8 grid max-w-xl grid-cols-3 gap-3">
              <div className="rounded-2xl border border-white/10 bg-white/[0.07] p-3 backdrop-blur"><p className="text-xl font-black text-emerald-300">🌳</p><p className="mt-2 text-xs font-semibold text-emerald-50">Biodiversité</p></div>
              <div className="rounded-2xl border border-white/10 bg-white/[0.07] p-3 backdrop-blur"><p className="text-xl font-black text-emerald-300">💧</p><p className="mt-2 text-xs font-semibold text-emerald-50">Ressources</p></div>
              <div className="rounded-2xl border border-white/10 bg-white/[0.07] p-3 backdrop-blur"><p className="text-xl font-black text-emerald-300">♻️</p><p className="mt-2 text-xs font-semibold text-emerald-50">Cadre de vie</p></div>
            </div>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <a href="#signaler" className="inline-flex min-h-12 items-center justify-center rounded-xl bg-emerald-300 px-6 py-3 text-sm font-extrabold text-emerald-950 shadow-lg shadow-emerald-950/20 transition hover:-translate-y-0.5 hover:bg-emerald-200">Signaler une atteinte <span className="ml-2">↗</span></a>
              <a href="#suivi" className="inline-flex min-h-12 items-center justify-center rounded-xl border border-white/20 bg-white/[0.08] px-6 py-3 text-sm font-bold text-white transition hover:bg-white/15">Suivre mes alertes</a>
            </div>
            </div>
            <div className="relative hidden lg:block">
              <div className="absolute -inset-5 rounded-[2.5rem] bg-emerald-300/10 blur-2xl" />
              <div className="relative rounded-[2rem] border border-white/15 bg-white/[0.08] p-7 shadow-2xl backdrop-blur-xl">
                <div className="flex items-center justify-between"><span className="text-xs font-bold uppercase tracking-[.18em] text-emerald-200">Agir localement</span><span className="rounded-full bg-emerald-300/15 px-3 py-1 text-xs font-bold text-emerald-200">Signal-Moi Vert</span></div>
                <div className="mt-8 flex h-44 items-center justify-center rounded-2xl bg-[radial-gradient(circle_at_50%_45%,rgba(110,231,183,.22),transparent_55%),linear-gradient(145deg,rgba(255,255,255,.09),rgba(255,255,255,.02))] text-7xl">🌍</div>
                <h2 className="mt-6 text-2xl font-extrabold">Du constat à l’action collective</h2>
                <p className="mt-3 text-sm leading-6 text-emerald-50/75">Chaque observation peut contribuer à mieux comprendre les enjeux environnementaux et à orienter les réponses sur le terrain.</p>
                <div className="mt-6 flex items-center gap-3 border-t border-white/10 pt-5"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-300/15">📍</span><span className="text-sm font-semibold text-emerald-100">Ancré dans les territoires de Sédhiou</span></div>
              </div>
            </div>
          </div>
        </section>

        <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
          <section className="grid gap-4 sm:grid-cols-3" aria-label="Indicateurs de suivi">
            {[
              { label: 'Mes alertes enregistrées', value: user ? counts.total : '—', icon: '📋' },
              { label: 'Alertes à suivre', value: user ? counts.active : '—', icon: '🔎' },
              { label: 'Alertes résolues', value: user ? counts.resolved : '—', icon: '🌱' },
            ].map((item) => (
              <article key={item.label} className="vert-stat-card rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm transition duration-300 hover:-translate-y-1 hover:border-emerald-300 hover:shadow-lg">
                <div className="flex items-center justify-between"><span className="text-sm font-medium text-slate-600">{item.label}</span><span className="text-2xl">{item.icon}</span></div>
                <p className="mt-3 text-3xl font-black text-emerald-800">{item.value}</p>
              </article>
            ))}
          </section>

          <section className="grid gap-6 lg:grid-cols-2">
            <div className="vert-domain-section order-2 space-y-5">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">Nos domaines d’action</p>
                <h2 className="mt-2 text-2xl font-extrabold text-slate-950">Observer pour mieux agir</h2>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                {categories.map((category) => (
                  <article key={category.value} className="vert-category-card group flex items-start gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition duration-300 hover:-translate-y-1 hover:border-emerald-300 hover:shadow-lg">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-xl transition duration-300 group-hover:scale-110 group-hover:bg-emerald-100">{category.icon}</span>
                    <div><h3 className="font-bold text-slate-900">{category.label}</h3><p className="mt-1 text-sm leading-5 text-slate-600">{category.help}</p></div>
                  </article>
                ))}
              </div>
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
                <h3 className="font-bold text-emerald-950">Une démarche de terrain</h3>
                <p className="mt-2 text-sm leading-6 text-emerald-900">Les informations recueillies contribueront au diagnostic territorial de Sédhiou et à la préparation d’actions avec les communautés et les collectivités.</p>
              </div>
            </div>

            <section aria-labelledby="vert-method-title" className="vert-method-section order-3 rounded-[1.75rem] border border-emerald-100 bg-white p-6 shadow-sm sm:p-8">
              <div className="max-w-2xl">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">Une démarche simple</p>
                <h2 id="vert-method-title" className="mt-2 text-2xl font-extrabold text-slate-950">De l’observation au suivi</h2>
                <p className="mt-2 text-sm leading-6 text-slate-600">Chaque contribution aide à mieux documenter les réalités environnementales du territoire.</p>
              </div>
              <div className="mt-6 grid gap-4 md:grid-cols-3">
                <article className="rounded-2xl bg-emerald-50 p-5"><span className="text-2xl">01</span><h3 className="mt-3 font-extrabold text-slate-950">Décrire</h3><p className="mt-2 text-sm leading-6 text-slate-600">Choisissez une catégorie, une commune et décrivez le problème observé.</p></article>
                <article className="rounded-2xl bg-emerald-50 p-5"><span className="text-2xl">02</span><h3 className="mt-3 font-extrabold text-slate-950">Localiser</h3><p className="mt-2 text-sm leading-6 text-slate-600">Précisez le quartier et, si vous le souhaitez, ajoutez votre position GPS.</p></article>
                <article className="rounded-2xl bg-emerald-50 p-5"><span className="text-2xl">03</span><h3 className="mt-3 font-extrabold text-slate-950">Suivre</h3><p className="mt-2 text-sm leading-6 text-slate-600">Connectez-vous pour retrouver vos signalements et suivre leur statut.</p></article>
              </div>
            </section>

            {user && ['admin', 'administrateur', 'environnement', 'environnementaliste', 'coordinateur_vert', 'relais_vert'].includes(String(user.role || '').trim().toLowerCase()) && (
              <div className="vert-coordination-section order-4 rounded-2xl border border-emerald-200 bg-emerald-950 p-5 text-white sm:flex sm:items-center sm:justify-between">
                <div><p className="text-xs font-bold uppercase tracking-[.18em] text-emerald-300">Espace de coordination</p><h2 className="mt-1 text-lg font-extrabold">Piloter les alertes et le diagnostic territorial</h2><p className="mt-1 text-sm text-emerald-100/80">Indicateurs, historique des alertes et préparation des sept communes pilotes proposées.</p></div>
                <Link href="/vert/observatoire" className="mt-4 inline-flex rounded-xl bg-emerald-300 px-4 py-3 text-sm font-extrabold text-emerald-950 hover:bg-emerald-200 sm:mt-0">Ouvrir l’observatoire ↗</Link>
              </div>
            )}

            <section id="signaler" className="vert-form-section order-1 scroll-mt-28 rounded-[1.75rem] border border-emerald-200 bg-white p-5 shadow-xl shadow-emerald-950/[0.06] sm:p-8 lg:col-span-2 lg:p-9">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">Contribuer</p>
              <h2 className="mt-2 text-2xl font-extrabold text-slate-950">Signaler un problème environnemental</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">Décrivez le problème et indiquez la commune concernée. La position GPS est facultative.</p>
              {!authLoading && !user && (
                <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
                  Vous devez être connecté pour envoyer et suivre un signalement.
                  <Link href="/login" className="ml-1 font-bold underline underline-offset-2">Se connecter</Link>
                </div>
              )}
              <form onSubmit={submitReport} className="mt-6 space-y-5">
                <div><label htmlFor="title" className="mb-2 block text-sm font-semibold text-slate-700">Titre du signalement</label><input id="title" name="title" required maxLength={180} value={form.title} onChange={updateField} placeholder="Ex. Dépôt sauvage près du marché" className="w-full rounded-xl border border-slate-300 px-4 py-3 text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100" /></div>
                <div><label htmlFor="category" className="mb-2 block text-sm font-semibold text-slate-700">Catégorie</label><select id="category" name="category" value={form.category} onChange={updateField} className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 focus:border-emerald-600">{categories.map((item) => <option key={item.value} value={item.value}>{item.icon} {item.label}</option>)}</select></div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div><label htmlFor="commune" className="mb-2 block text-sm font-semibold text-slate-700">Commune</label><input id="commune" name="commune" required maxLength={120} value={form.commune} onChange={updateField} className="w-full rounded-xl border border-slate-300 px-4 py-3 text-slate-900 focus:border-emerald-600" /></div>
                  <div><label htmlFor="locality" className="mb-2 block text-sm font-semibold text-slate-700">Quartier / localité</label><input id="locality" name="locality" maxLength={180} value={form.locality} onChange={updateField} placeholder="Facultatif" className="w-full rounded-xl border border-slate-300 px-4 py-3 text-slate-900 focus:border-emerald-600" /></div>
                </div>
                <div><label htmlFor="description" className="mb-2 block text-sm font-semibold text-slate-700">Description</label><textarea id="description" name="description" required minLength={8} maxLength={5000} rows={5} value={form.description} onChange={updateField} placeholder="Décrivez le lieu, la situation observée et ses conséquences…" className="w-full rounded-xl border border-slate-300 px-4 py-3 text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100" /></div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-semibold text-slate-800">📍 Localisation GPS</p><p className="mt-1 text-xs text-slate-500">Facultative — votre navigateur demandera votre autorisation.</p></div><button type="button" onClick={useMyLocation} className="rounded-xl border border-emerald-200 bg-white px-4 py-2 text-sm font-bold text-emerald-800 hover:bg-emerald-50">Utiliser ma position</button></div>
                  {locationMessage && <p role="status" className="mt-3 text-xs text-slate-600">{locationMessage}</p>}
                  {form.latitude && <p className="mt-2 text-xs font-medium text-emerald-800">Coordonnées prêtes : {form.latitude}, {form.longitude}</p>}
                </div>
                {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
                {message && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
                <button type="submit" disabled={!user || submitting} className="w-full rounded-xl bg-emerald-700 px-5 py-3.5 font-bold text-white shadow-lg shadow-emerald-900/10 transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50">{submitting ? 'Envoi en cours…' : 'Envoyer mon signalement'}</button>
              </form>
            </section>
          </section>

          <section id="suivi" className="scroll-mt-28">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">Transparence</p><h2 className="mt-2 text-2xl font-extrabold text-slate-950">Suivi de mes signalements</h2></div>{user && <button type="button" onClick={loadReports} className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Actualiser</button>}</div>
            {!user ? <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">Connectez-vous pour consulter vos alertes. <Link href="/login" className="font-bold text-emerald-700 underline">Connexion</Link></div>
              : loadingReports ? <div className="rounded-2xl bg-white p-6 text-sm text-slate-500">Chargement de vos signalements…</div>
              : reports.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">Aucun signalement environnemental pour le moment.</div>
              : <div className="space-y-3">{reports.map((report) => <article key={report.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">{categories.find((item) => item.value === report.category)?.label || report.category} · {report.commune}</p><h3 className="mt-1 text-lg font-bold text-slate-950">{report.title}</h3><p className="mt-2 text-sm leading-6 text-slate-600">{report.description}</p><p className="mt-2 text-xs text-slate-400">{report.locality || 'Localité non précisée'} · {report.created_at ? new Date(report.created_at).toLocaleDateString('fr-FR') : ''}</p></div><span className="inline-flex w-fit rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800">{statusLabels[report.status] || report.status}</span></div></article>)}</div>}
          </section>
        </div>
      </main>

      {showSupportPrompt && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/70 px-4 py-6 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="vert-support-title">
          <div className="w-full max-w-md overflow-hidden rounded-[1.75rem] bg-white shadow-2xl">
            <div className="bg-gradient-to-br from-emerald-900 via-emerald-700 to-teal-600 p-6 text-white">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15 text-3xl" aria-hidden="true">🌱</div>
              <p className="mt-4 text-xs font-extrabold uppercase tracking-[.18em] text-emerald-100">Merci pour votre vigilance</p>
              <h2 id="vert-support-title" className="mt-2 text-2xl font-black">Votre alerte environnementale est enregistrée.</h2>
              <p className="mt-2 text-sm leading-6 text-emerald-50">Vous pouvez contribuer volontairement à la continuité de Signal-Moi et de son observatoire environnemental.</p>
            </div>
            <div className="p-6">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-center">
                <p className="text-sm font-semibold text-emerald-900">Petit soutien proposé</p>
                <p className="mt-1 text-4xl font-black text-emerald-800">100 F <span className="text-base">CFA</span></p>
                <p className="mt-2 text-xs leading-5 text-emerald-800">Facultatif : votre alerte est déjà enregistrée, même sans contribution.</p>
              </div>
              <Link href="/donate?amount=100" className="mt-5 flex w-full items-center justify-center rounded-xl bg-emerald-700 px-5 py-3.5 text-sm font-extrabold text-white transition hover:bg-emerald-800">Soutenir Signal-Moi · 100 F CFA</Link>
              <button type="button" onClick={() => setShowSupportPrompt(false)} className="mt-3 w-full rounded-xl border border-slate-300 px-5 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-50">Plus tard</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
