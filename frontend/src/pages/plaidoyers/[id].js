import { useEffect, useState } from 'react'
import Head from 'next/head'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { API_BASE } from '../../config/api'

export default function PlaidoyerDetail() {
  const router = useRouter()
  const { id } = router.query
  const [plaidoyer, setPlaidoyer] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!id) return
    let active = true
    const load = async () => {
      setLoading(true)
      try {
        const response = await fetch(`${API_BASE}/api/plaidoyers/${id}`)
        if (!response.ok) throw new Error('Ce plaidoyer est introuvable ou n’est plus disponible.')
        const data = await response.json()
        if (active) { setPlaidoyer(data); setError('') }
      } catch (err) {
        if (active) { setError(err.message || 'Impossible de charger le plaidoyer.'); setPlaidoyer(null) }
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    return () => { active = false }
  }, [id])

  if (loading) return <main className="advocacy-page flex min-h-screen items-center justify-center bg-[#071a17] pt-20 text-white"><div className="h-12 w-12 animate-spin rounded-full border-4 border-emerald-200/20 border-t-emerald-300" aria-label="Chargement" /></main>

  if (error || !plaidoyer) return (
    <main className="advocacy-page flex min-h-screen items-center justify-center bg-[#071a17] px-4 pt-20 text-white">
      <div className="w-full max-w-lg rounded-3xl border border-white/15 bg-[#0b2420] p-8 text-center shadow-2xl">
        <span className="text-4xl">📄</span>
        <h1 className="mt-4 text-2xl font-black text-white">Plaidoyer indisponible</h1>
        <p className="mt-3 text-slate-300">{error || 'Ce contenu ne peut pas être affiché.'}</p>
        <Link href="/plaidoyers" className="mt-6 inline-flex rounded-xl bg-emerald-300 px-5 py-3 font-bold text-emerald-950">Retour aux plaidoyers</Link>
      </div>
    </main>
  )

  const signatures = Number(plaidoyer.nombre_signatures_total || 0)
  const goal = Number(plaidoyer.objectif_signatures || 0)
  const progress = goal > 0 ? Math.min(100, Math.round((signatures / goal) * 100)) : null

  return (
    <>
      <Head>
        <title>{plaidoyer.titre} | Plaidoyers Signal-Moi</title>
        <meta name="description" content={plaidoyer.description || 'Découvrez ce plaidoyer citoyen sur Signal-Moi.'} />
      </Head>
      <main className="advocacy-page min-h-screen bg-[#071a17] pb-16 pt-16 text-white">
        <section className="page-hero-animated relative overflow-hidden bg-gradient-to-br from-[#041b17] via-[#073b30] to-[#101d36] py-14 sm:py-20">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_15%_15%,rgba(52,211,153,.24),transparent_34%),radial-gradient(circle_at_90%_90%,rgba(99,102,241,.18),transparent_30%)]" />
          <div className="relative mx-auto max-w-5xl px-4 sm:px-6">
            <Link href="/plaidoyers" className="inline-flex rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm font-bold text-white hover:bg-white/20">← Tous les plaidoyers</Link>
            <p className="mt-8 text-xs font-extrabold uppercase tracking-[.2em] text-emerald-200">Mobilisation citoyenne · {plaidoyer.categorie || 'Cause communautaire'}</p>
            <h1 className="mt-4 max-w-4xl text-3xl font-black leading-tight text-white sm:text-4xl lg:text-5xl">{plaidoyer.titre}</h1>
            <p className="mt-5 max-w-3xl text-base leading-8 text-emerald-50">{plaidoyer.description}</p>
          </div>
        </section>
        <section className="mx-auto grid max-w-5xl gap-6 px-4 py-10 sm:px-6 lg:grid-cols-[1fr_300px]">
          <article className="interactive-card rounded-3xl border border-emerald-100/15 bg-[#0b2420] p-6 shadow-2xl sm:p-9">
            <p className="text-xs font-extrabold uppercase tracking-[.18em] text-emerald-300">Comprendre la démarche</p>
            <h2 className="mt-3 text-2xl font-black text-white">Pourquoi ce plaidoyer compte</h2>
            <p className="mt-5 whitespace-pre-line text-base leading-8 text-slate-200">{plaidoyer.contenu || plaidoyer.description || 'Aucun détail supplémentaire n’a été publié pour le moment.'}</p>
            <div className="mt-8 grid gap-3 border-t border-white/10 pt-6 sm:grid-cols-2">
              <div className="rounded-2xl bg-[#12352e] p-4"><p className="text-xs font-bold text-emerald-200">Publié le</p><p className="mt-2 font-semibold text-white">{plaidoyer.created_at ? new Date(plaidoyer.created_at).toLocaleDateString('fr-FR') : 'Non renseigné'}</p></div>
              <div className="rounded-2xl bg-[#12352e] p-4"><p className="text-xs font-bold text-emerald-200">Mis à jour le</p><p className="mt-2 font-semibold text-white">{plaidoyer.updated_at ? new Date(plaidoyer.updated_at).toLocaleDateString('fr-FR') : 'Non renseigné'}</p></div>
            </div>
          </article>
          <aside className="interactive-card h-fit rounded-3xl border border-emerald-100/15 bg-[#0b2420] p-6 shadow-2xl">
            <p className="text-xs font-extrabold uppercase tracking-[.18em] text-emerald-300">Mobilisation</p>
            <p className="mt-3 text-4xl font-black text-white">{signatures.toLocaleString('fr-FR')}</p>
            <p className="mt-1 text-sm text-slate-300">signature{signatures > 1 ? 's' : ''} recueillie{signatures > 1 ? 's' : ''}</p>
            {goal > 0 && <>
              <div className="mt-5 h-3 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-emerald-300 transition-all duration-1000" style={{ width: `${progress}%` }} /></div>
              <p className="mt-2 text-xs font-bold text-emerald-100">{progress}% de l’objectif de {goal.toLocaleString('fr-FR')} signatures</p>
            </>}
            <div className="mt-6 space-y-3 text-sm">
              <div className="rounded-xl bg-[#12352e] p-3"><p className="text-slate-300">Signatures authentifiées</p><p className="mt-1 text-lg font-extrabold text-white">{Number(plaidoyer.nombre_signatures_auth || 0).toLocaleString('fr-FR')}</p></div>
              <div className="rounded-xl bg-[#12352e] p-3"><p className="text-slate-300">Signatures anonymes</p><p className="mt-1 text-lg font-extrabold text-white">{Number(plaidoyer.nombre_signatures_anonymes || 0).toLocaleString('fr-FR')}</p></div>
            </div>
            <Link href="/contact" className="mt-6 inline-flex w-full justify-center rounded-xl bg-emerald-300 px-4 py-3 text-center font-extrabold text-emerald-950 hover:bg-emerald-200">Contacter Signal-Moi</Link>
          </aside>
        </section>
      </main>
    </>
  )
}
