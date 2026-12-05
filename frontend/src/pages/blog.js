import { useEffect, useMemo, useState } from 'react'
import Head from 'next/head'
import Link from 'next/link'
import { API_BASE } from '../config/api'

const formatDate = (value) => value ? new Date(value).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : ''

export default function Blog() {
  const [posts, setPosts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('Toutes')

  useEffect(() => {
    let active = true
    fetch(`${API_BASE}/api/posts`)
      .then(async response => {
        const payload = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(payload.error || 'Le blog est momentanément indisponible.')
        return Array.isArray(payload.data) ? payload.data.filter(post => post && typeof post === 'object') : []
      })
      .then(data => { if (active) setPosts(data) })
      .catch(err => { if (active) setError(err.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const categories = useMemo(() => ['Toutes', ...new Set(posts.map(post => typeof post.category === 'string' ? post.category : '').filter(Boolean))], [posts])
  const filtered = useMemo(() => posts.filter(post => (category === 'Toutes' || post.category === category) && `${post.title || ''} ${post.excerpt || ''}`.toLowerCase().includes(query.toLowerCase())), [posts, query, category])

  return (
    <>
      <Head><title>Blog Signal-Moi | Actualités et initiatives citoyennes</title><meta name="description" content="Retrouvez les actualités, conseils et initiatives de la communauté Signal-Moi."/><meta property="og:title" content="Blog Signal-Moi"/><meta property="og:description" content="Actualités, conseils et initiatives citoyennes."/></Head>
      <main className="min-h-screen bg-slate-50 pb-16 pt-24">
        <section className="relative overflow-hidden bg-gradient-to-br from-emerald-950 via-emerald-800 to-teal-700 text-white">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
            <Link href="/" className="text-sm font-semibold text-emerald-100 hover:text-white">← Accueil</Link>
            <p className="mt-8 text-xs font-bold uppercase tracking-[.25em] text-emerald-200">Le journal de la communauté</p>
            <h1 className="mt-3 max-w-3xl text-4xl font-black tracking-tight sm:text-6xl">Le blog Signal-Moi</h1>
            <p className="mt-5 max-w-2xl text-lg leading-8 text-emerald-50">Actualités, conseils pratiques, retours d’expérience et initiatives qui font avancer nos communautés.</p>
            <div className="mt-8 max-w-xl"><label htmlFor="blog-search" className="sr-only">Rechercher un article</label><input id="blog-search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Rechercher un article…" className="w-full rounded-2xl border border-white/20 bg-white px-5 py-4 text-slate-900 shadow-xl outline-none focus:ring-4 focus:ring-emerald-300/40"/></div>
            <div className="mt-4 flex flex-wrap gap-2">{categories.map(item=><button key={item} onClick={()=>setCategory(item)} className={category===item ? 'rounded-full bg-white px-4 py-2 text-sm font-bold text-emerald-900' : 'rounded-full border border-white/30 bg-white/10 px-4 py-2 text-sm font-semibold text-white hover:bg-white/20'}>{item}</button>)}</div>
          </div>
        </section>
        <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="mb-7 flex items-end justify-between gap-4"><div><p className="text-sm font-bold uppercase tracking-wider text-emerald-700">À lire</p><h2 className="mt-1 text-2xl font-black text-slate-950">Nos publications</h2></div><span className="text-sm text-slate-500">{posts.length} article{posts.length > 1 ? 's' : ''}</span></div>
          {loading ? <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">{[1,2,3].map(n=><div key={n} className="h-80 animate-pulse rounded-3xl bg-white shadow-sm"/>)}</div> : error ? <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-6 text-red-800">{error}</div> : filtered.length === 0 ? <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center"><p className="text-lg font-bold text-slate-800">{posts.length ? 'Aucun article ne correspond à votre recherche.' : 'Les premières publications arrivent bientôt.'}</p><p className="mt-2 text-sm text-slate-500">{posts.length ? 'Essayez un autre mot-clé.' : 'Revenez prochainement découvrir les actualités de Signal-Moi.'}</p></div> : <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">{filtered.map(post=><article key={post.id} className="group flex min-w-0 flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl">{typeof post.featured_image === 'string' && post.featured_image.trim() ? <img src={post.featured_image.startsWith('http') ? post.featured_image : `${API_BASE}${post.featured_image}`} alt="" className="h-52 w-full object-cover" onError={e => { e.currentTarget.style.display = 'none' }}/> : <div className="flex h-52 items-center justify-center bg-gradient-to-br from-emerald-100 to-teal-200 text-5xl">📰</div>}<div className="flex flex-1 flex-col p-6"><div className="flex flex-wrap items-center gap-2"><p className="text-xs font-bold uppercase tracking-wider text-emerald-700">{formatDate(post.published_at)}</p><span className="rounded-full bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-800">{post.category || 'Actualités'}</span></div><h3 className="mt-3 text-xl font-black leading-snug text-slate-950">{post.title || 'Publication Signal-Moi'}</h3><p className="mt-3 line-clamp-3 flex-1 text-sm leading-6 text-slate-600">{post.excerpt || 'Découvrez cette publication de Signal-Moi.'}</p><div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4"><span className="text-xs text-slate-500">{post.author ? `${post.author.prenom || ''} ${post.author.nom || ''}`.trim() : 'Équipe Signal-Moi'}</span><Link href={`/blog/${post.slug || post.id}`} className="font-bold text-emerald-700 group-hover:text-emerald-900">Lire l’article →</Link></div></div></article>)}</div>}
        </section>
      </main>
    </>
  )
}
