import { useEffect, useMemo, useState } from 'react'
import Head from 'next/head'
import Link from 'next/link'
import { API_BASE } from './src/config/api'

const TYPES = [
  ['all', 'Toutes les campagnes', '🌍'],
  ['formation', 'Formations', '🎓'],
  ['activite', 'Activités', '🤝'],
  ['sensibilisation', 'Sensibilisation', '📢'],
  ['marche', 'Marches', '🚶'],
  ['conference', 'Conférences', '🎤'],
  ['autre', 'Autres', '✨']
]

const imageUrl = (url) => {
  if (!url) return ''
  return /^https?:\/\//i.test(url) ? url : `${API_BASE}${url.startsWith('/') ? '' : '/'}${url}`
}
const dateLabel = (value) => value ? new Date(value).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : 'Date à préciser'
const typeLabel = (type) => TYPES.find(([key]) => key === type)?.[1] || 'Initiative citoyenne'
const typeIcon = (type) => TYPES.find(([key]) => key === type)?.[2] || '✨'

export default function Campagnes() {
  const [campagnes, setCampagnes] = useState([])
  const [filter, setFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const response = await fetch(`${API_BASE}/api/campagnes`)
        if (!response.ok) throw new Error('Les campagnes ne sont pas disponibles pour le moment.')
        const data = await response.json()
        if (active) {
          setCampagnes(Array.isArray(data) ? data : [])
          setError('')
        }
      } catch (err) {
        if (active) setError(err.message || 'Impossible de charger les campagnes.')
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    const interval = window.setInterval(load, 60000)
    return () => { active = false; window.clearInterval(interval) }
  }, [])

  const filtered = useMemo(
    () => campagnes.filter((item) => filter === 'all' || item.type === filter),
    [campagnes, filter]
  )

  return (
    <>
      <Head>
        <title>Campagnes citoyennes | Signal-Moi</title>
        <meta name="description" content="Découvrez les campagnes et initiatives citoyennes de Signal-Moi. Participez aux actions de votre communauté." />
      </Head>
      <main className="campaigns-page min-h-screen overflow-hidden bg-[#071a17] pt-16 text-white">
        <section className="page-hero-animated relative isolate overflow-hidden bg-gradient-to-br from-[#041b17] via-[#073b30] to-[#101d36] py-16 sm:py-24">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_15%_20%,rgba(52,211,153,.25),transparent_32%),radial-gradient(circle_at_85%_80%,rgba(59,130,246,.2),transparent_32%)]" />
          <div className="hero-copy-enter relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-4xl">
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200/25 bg-emerald-200/10 px-4 py-2 text-xs font-extrabold uppercase tracking-[.2em] text-emerald-100">Signal-Moi · Actions collectives</span>
              <h1 className="mt-6 text-4xl font-black leading-[1.05] tracking-tight text-white sm:text-5xl lg:text-6xl">Les idées prennent vie <span className="text-emerald-300">sur le terrain.</span></h1>
              <p className="mt-6 max-w-2xl text-base leading-8 text-emerald-50 sm:text-lg">Retrouvez les initiatives proposées par les acteurs de la communauté. Découvrez leurs objectifs, les lieux et les dates, puis inscrivez-vous pour prendre part à l’action.</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <a href="#liste-campagnes" className="rounded-xl bg-emerald-300 px-6 py-3 font-extrabold text-emerald-950 shadow-lg shadow-emerald-950/30 transition hover:-translate-y-1 hover:bg-emerald-200">Découvrir les campagnes ↓</a>
                <Link href="/contact" className="rounded-xl border border-white/25 bg-white/10 px-6 py-3 font-bold text-white transition hover:bg-white/20">Proposer une initiative</Link>
              </div>
            </div>
            <div className="mt-12 grid max-w-3xl gap-3 sm:grid-cols-3">
              {[
                ['01', 'Découvrir', 'Parcourir les actions ouvertes à la communauté.'],
                ['02', 'Participer', 'Choisir une initiative et consulter ses informations.'],
                ['03', 'S’engager', 'S’inscrire et contribuer à sa réalisation.']
              ].map(([number, title, description]) => (
                <article key={number} className="rounded-2xl border border-white/15 bg-white/[.08] p-5 backdrop-blur-md">
                  <span className="text-sm font-black text-emerald-300">{number}</span>
                  <h2 className="mt-3 text-lg font-extrabold text-white">{title}</h2>
                  <p className="mt-2 text-sm leading-6 text-emerald-50">{description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="liste-campagnes" className="scroll-mt-24 bg-[#071a17] py-12 sm:py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-[.2em] text-emerald-300">Le calendrier citoyen</p>
                <h2 className="mt-2 text-3xl font-black text-white sm:text-4xl">Campagnes et initiatives</h2>
                <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-300">Les informations ci-dessous proviennent des campagnes publiées sur Signal-Moi.</p>
              </div>
              {!loading && <span className="rounded-full border border-emerald-200/20 bg-emerald-300/10 px-4 py-2 text-sm font-bold text-emerald-100">{filtered.length} résultat{filtered.length > 1 ? 's' : ''}</span>}
            </div>

            <div className="filter-panel mb-8 flex flex-wrap gap-2 rounded-2xl border border-emerald-100/15 bg-[#0b2420] p-3">
              {TYPES.map(([key, label, icon]) => (
                <button key={key} type="button" onClick={() => setFilter(key)} aria-pressed={filter === key}
                  className={`rounded-xl px-4 py-2.5 text-sm font-bold transition ${filter === key ? 'active bg-emerald-300 text-emerald-950 shadow-lg shadow-emerald-950/30' : 'bg-[#12352e] text-white hover:bg-[#19483d]'}`}>
                  <span className="mr-1.5">{icon}</span>{label}
                </button>
              ))}
            </div>

            {loading ? (
              <div className="grid gap-5 md:grid-cols-2">
                {[1, 2, 3, 4].map((item) => <div key={item} className="h-80 animate-pulse rounded-3xl border border-white/10 bg-white/10" />)}
              </div>
            ) : error ? (
              <div className="rounded-2xl border border-rose-300/30 bg-rose-950/40 p-6 text-rose-100" role="alert">
                <p className="font-bold">{error}</p>
                <button type="button" onClick={() => window.location.reload()} className="mt-4 rounded-xl bg-white px-4 py-2 text-sm font-bold text-slate-900">Réessayer</button>
              </div>
            ) : filtered.length === 0 ? (
              <div className="empty-state rounded-3xl border border-dashed border-emerald-100/25 bg-[#0b2420] px-6 py-14 text-center">
                <span className="text-5xl">🌱</span>
                <h3 className="mt-5 text-2xl font-extrabold text-white">{campagnes.length ? 'Aucune campagne dans cette catégorie' : 'Aucune campagne publiée pour le moment'}</h3>
                <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-slate-300">{campagnes.length ? 'Essayez une autre catégorie pour consulter les initiatives disponibles.' : 'Les nouvelles initiatives apparaîtront ici dès leur publication. Revenez bientôt !'}</p>
                {campagnes.length > 0 && <button onClick={() => setFilter('all')} className="mt-6 rounded-xl bg-emerald-300 px-5 py-3 font-bold text-emerald-950">Voir toutes les campagnes</button>}
              </div>
            ) : (
              <div className="card-stagger grid gap-6 md:grid-cols-2">
                {filtered.map((campagne) => {
                  const start = campagne.date_debut ? new Date(campagne.date_debut) : null
                  const end = campagne.date_fin ? new Date(campagne.date_fin) : null
                  const status = end && end < new Date() ? 'Terminée' : start && start > new Date() ? 'À venir' : 'En cours'
                  const cover = imageUrl(campagne.banner_url || campagne.image_url || campagne.image)
                  return (
                    <article key={campagne.id} className="interactive-card overflow-hidden rounded-3xl border border-emerald-100/15 bg-[#0b2420] shadow-xl shadow-black/20">
                      {cover ? (
                        <div className="relative h-52 overflow-hidden bg-[#12352e]">
                          <img src={cover} alt={campagne.titre || 'Illustration de campagne'} className="h-full w-full object-cover transition duration-700 hover:scale-105" loading="lazy" />
                          <span className="absolute left-4 top-4 rounded-full border border-white/20 bg-[#062b25]/90 px-3 py-1.5 text-xs font-extrabold text-white">{typeIcon(campagne.type)} {typeLabel(campagne.type)}</span>
                        </div>
                      ) : (
                        <div className="relative flex h-36 items-center justify-center bg-[radial-gradient(circle_at_50%_0%,rgba(52,211,153,.25),transparent_70%),linear-gradient(135deg,#0b3a30,#122b38)]">
                          <span className="text-5xl">{typeIcon(campagne.type)}</span>
                          <span className="absolute left-4 top-4 rounded-full border border-white/20 bg-black/20 px-3 py-1.5 text-xs font-extrabold text-white">{typeLabel(campagne.type)}</span>
                        </div>
                      )}
                      <div className="p-6">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <span className="text-xs font-extrabold uppercase tracking-[.16em] text-emerald-300">{typeLabel(campagne.type)}</span>
                          <span className={`rounded-full px-3 py-1 text-xs font-extrabold ${status === 'En cours' ? 'bg-emerald-300/15 text-emerald-200' : status === 'À venir' ? 'bg-sky-300/15 text-sky-200' : 'bg-slate-400/15 text-slate-200'}`}>{status}</span>
                        </div>
                        <h3 className="mt-4 text-2xl font-extrabold leading-tight text-white">{campagne.titre}</h3>
                        <p className="mt-3 line-clamp-4 text-sm leading-7 text-slate-300">{campagne.description || 'Les détails de cette initiative seront communiqués par son organisateur.'}</p>
                        <dl className="mt-5 grid gap-3 border-t border-white/10 pt-5 text-sm sm:grid-cols-2">
                          <div><dt className="font-bold text-emerald-200">📅 Dates</dt><dd className="mt-1 text-slate-200">{dateLabel(campagne.date_debut)}{campagne.date_fin ? ` – ${dateLabel(campagne.date_fin)}` : ''}</dd></div>
                          <div><dt className="font-bold text-emerald-200">📍 Lieu</dt><dd className="mt-1 text-slate-200">{campagne.lieu || 'À préciser'}</dd></div>
                          {campagne.capacite_max != null && <div><dt className="font-bold text-emerald-200">👥 Capacité</dt><dd className="mt-1 text-slate-200">{campagne.capacite_max} personnes</dd></div>}
                        </dl>
                        <Link href={`/campagnes/${campagne.id}`} className="mt-6 inline-flex w-full items-center justify-center rounded-xl bg-emerald-300 px-5 py-3.5 text-sm font-extrabold text-emerald-950 shadow-lg shadow-emerald-950/20 transition hover:-translate-y-1 hover:bg-emerald-200">Consulter et participer <span className="ml-2">↗</span></Link>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </div>
        </section>
      </main>
    </>
  )
}
