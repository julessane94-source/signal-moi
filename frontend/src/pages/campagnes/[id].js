import { useEffect, useState } from 'react'
import { useRouter } from 'next/router'
import Head from 'next/head'
import Link from 'next/link'
import { API_BASE } from '../../config/api'

const imageUrl = (url) => {
  if (!url) return ''
  if (/^https?:\/\//i.test(url)) {
    try {
      const parsed = new URL(url)
      if (parsed.pathname.startsWith('/uploads/')) return `${API_BASE}${parsed.pathname}`
      return url
    } catch { return '' }
  }
  return url.startsWith('/uploads/') ? `${API_BASE}${url}` : url
}
const formatDate = (value) => value ? new Date(value).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : 'À préciser'
const typeInfo = (type) => ({
  formation: ['🎓', 'Formation'],
  activite: ['🤝', 'Activité'],
  sensibilisation: ['📢', 'Sensibilisation'],
  marche: ['🚶', 'Marche'],
  conference: ['🎤', 'Conférence'],
  autre: ['✨', 'Initiative']
}[type] || ['✨', 'Initiative citoyenne'])

export default function DetailCampagne() {
  const router = useRouter()
  const { id } = router.query
  const [campagne, setCampagne] = useState(null)
  const [loading, setLoading] = useState(true)
  const [authToken, setAuthToken] = useState(null)
  const [isInscribed, setIsInscribed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const fetchCampagne = async () => {
    const response = await fetch(`${API_BASE}/api/campagnes/${id}`)
    if (!response.ok) throw new Error('Campagne non trouvée')
    const data = await response.json()
    setCampagne(data)
    return data
  }

  useEffect(() => {
    if (!id) return
    let active = true
    const load = async () => {
      try {
        const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null
        if (active) setAuthToken(token)
        const response = await fetch(`${API_BASE}/api/campagnes/${id}`)
        if (!response.ok) throw new Error('Cette campagne est introuvable ou n’est plus disponible.')
        const data = await response.json()
        if (active) setCampagne(data)
        if (token) {
          const check = await fetch(`${API_BASE}/api/campagnes/${id}/inscrit`, { headers: { Authorization: `Bearer ${token}` } })
          if (check.ok) {
            const state = await check.json()
            if (active) setIsInscribed(Boolean(state.isInscribed))
          }
        }
      } catch (err) {
        if (active) setError(err.message || 'Impossible de charger cette campagne.')
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    return () => { active = false }
  }, [id])

  const changeRegistration = async (method) => {
    const token = authToken || localStorage.getItem('token')
    if (!token) { router.push('/login'); return }
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const response = await fetch(`${API_BASE}/api/campagnes/${id}/inscrire`, {
        method,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }
      })
      const data = response.status === 204 ? {} : await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || (method === 'POST' ? 'Inscription impossible.' : 'Désinscription impossible.'))
      setIsInscribed(method === 'POST')
      setMessage(method === 'POST' ? 'Votre inscription est confirmée.' : 'Votre désinscription a été prise en compte.')
      await fetchCampagne()
    } catch (err) {
      setError(err.message || 'Une erreur est survenue.')
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <main className="campaigns-page flex min-h-screen items-center justify-center bg-[#071a17] pt-20 text-white"><div className="h-12 w-12 animate-spin rounded-full border-4 border-emerald-200/20 border-t-emerald-300" aria-label="Chargement" /></main>
  if (!campagne) return <main className="campaigns-page flex min-h-screen items-center justify-center bg-[#071a17] px-4 pt-20 text-white"><div className="rounded-3xl border border-white/15 bg-[#0b2420] p-8 text-center"><h1 className="text-2xl font-black text-white">Campagne indisponible</h1><p className="mt-3 text-slate-300">{error || 'Cette campagne ne peut pas être affichée.'}</p><Link href="/campagnes" className="mt-6 inline-flex rounded-xl bg-emerald-300 px-5 py-3 font-bold text-emerald-950">Retour aux campagnes</Link></div></main>

  const [icon, label] = typeInfo(campagne.type)
  const capacity = Number(campagne.capacite_max || 0)
  const enrolled = Number(campagne.nombre_inscrits || 0)
  const remaining = capacity > 0 ? Math.max(0, capacity - enrolled) : null
  const full = remaining === 0 && capacity > 0
  const finished = campagne.date_fin ? new Date(campagne.date_fin) < new Date() : false
  const cover = imageUrl(campagne.banner_url || campagne.image_url || campagne.image)
  const progress = capacity > 0 ? Math.min(100, Math.round(enrolled / capacity * 100)) : 0

  return (
    <>
      <Head>
        <title>{campagne.titre} | Campagnes Signal-Moi</title>
        <meta name="description" content={campagne.description || 'Participez à cette initiative citoyenne sur Signal-Moi.'} />
      </Head>
      <main className="campaigns-page min-h-screen bg-[#071a17] pb-16 pt-16 text-white">
        <section className="page-hero-animated relative overflow-hidden bg-gradient-to-br from-[#041b17] via-[#07513d] to-[#10263b] py-12 sm:py-16">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_85%_10%,rgba(52,211,153,.22),transparent_34%)]" />
          <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
            <Link href="/campagnes" className="inline-flex rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm font-bold text-white hover:bg-white/20">← Toutes les campagnes</Link>
            <p className="mt-7 text-xs font-extrabold uppercase tracking-[.2em] text-emerald-200">{icon} {label}</p>
            <h1 className="mt-3 max-w-4xl text-3xl font-black leading-tight text-white sm:text-5xl">{campagne.titre}</h1>
            <p className="mt-4 max-w-3xl text-base leading-8 text-emerald-50">{campagne.description}</p>
          </div>
        </section>
        <section className="mx-auto grid max-w-6xl gap-6 px-4 py-10 sm:px-6 lg:grid-cols-[1fr_340px]">
          <div className="space-y-6">
            {cover && <div className="overflow-hidden rounded-3xl border border-white/10 bg-[#0b2420] shadow-2xl"><img src={cover} alt={campagne.titre} className="max-h-[440px] w-full object-cover" onError={(event) => { event.currentTarget.style.display = 'none' }} /></div>}
            <article className="interactive-card rounded-3xl border border-emerald-100/15 bg-[#0b2420] p-6 shadow-2xl sm:p-8">
              <p className="text-xs font-extrabold uppercase tracking-[.18em] text-emerald-300">À propos</p>
              <h2 className="mt-3 text-2xl font-black text-white">Une initiative pour la communauté</h2>
              <p className="mt-4 whitespace-pre-line text-base leading-8 text-slate-200">{campagne.description || 'Aucune description complémentaire n’a été publiée.'}</p>
              <div className="mt-8 grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl bg-[#12352e] p-4"><p className="text-xs font-bold text-emerald-200">📅 Début</p><p className="mt-2 font-semibold text-white">{formatDate(campagne.date_debut)}</p></div>
                <div className="rounded-2xl bg-[#12352e] p-4"><p className="text-xs font-bold text-emerald-200">📅 Fin</p><p className="mt-2 font-semibold text-white">{formatDate(campagne.date_fin)}</p></div>
                <div className="rounded-2xl bg-[#12352e] p-4 sm:col-span-2"><p className="text-xs font-bold text-emerald-200">📍 Lieu</p><p className="mt-2 font-semibold text-white">{campagne.lieu || 'Lieu à préciser'}</p></div>
              </div>
            </article>
          </div>
          <aside className="interactive-card h-fit rounded-3xl border border-emerald-100/15 bg-[#0b2420] p-6 shadow-2xl lg:sticky lg:top-24">
            <p className="text-xs font-extrabold uppercase tracking-[.18em] text-emerald-300">Participation</p>
            <p className="mt-4 text-4xl font-black text-white">{enrolled}</p>
            <p className="mt-1 text-sm text-slate-300">{capacity > 0 ? `inscrits sur ${capacity} places` : 'personnes déjà inscrites'}</p>
            {capacity > 0 && <><div className="mt-5 h-3 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-emerald-300 transition-all duration-700" style={{ width: `${progress}%` }} /></div><p className="mt-2 text-xs text-emerald-100">{remaining} place{remaining > 1 ? 's' : ''} disponible{remaining > 1 ? 's' : ''}</p></>}
            {message && <p role="status" className="mt-5 rounded-xl border border-emerald-300/20 bg-emerald-300/10 p-3 text-sm text-emerald-100">{message}</p>}
            {error && <p role="alert" className="mt-5 rounded-xl border border-rose-300/20 bg-rose-300/10 p-3 text-sm text-rose-100">{error}</p>}
            {finished ? <div className="mt-6 rounded-xl bg-white/10 p-4 text-center font-bold text-slate-200">Cette campagne est terminée.</div>
              : isInscribed ? <button disabled={busy} onClick={() => changeRegistration('DELETE')} className="mt-6 w-full rounded-xl border border-white/20 bg-white/10 px-4 py-3 font-bold text-white hover:bg-white/15 disabled:opacity-50">{busy ? 'Traitement…' : '✓ Inscrit · Se désinscrire'}</button>
              : <button disabled={busy || full} onClick={() => changeRegistration('POST')} className="mt-6 w-full rounded-xl bg-emerald-300 px-4 py-3 font-extrabold text-emerald-950 shadow-lg hover:bg-emerald-200 disabled:cursor-not-allowed disabled:opacity-50">{busy ? 'Traitement…' : full ? 'Campagne complète' : authToken ? 'Je participe' : 'Se connecter pour participer'}</button>}
            {!authToken && !finished && <p className="mt-3 text-center text-xs leading-5 text-slate-400">Une connexion est nécessaire pour confirmer votre inscription.</p>}
          </aside>
        </section>
      </main>
    </>
  )
}
