import { useEffect, useState } from 'react'
import Head from 'next/head'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { API_BASE } from '../../config/api'

export default function BlogArticle() {
  const router = useRouter()
  const [post, setPost] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!router.isReady || !router.query.slug) return
    let active = true
    fetch(`${API_BASE}/api/posts/${encodeURIComponent(router.query.slug)}`)
      .then(async response => {
        const payload = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(payload.error || 'Article introuvable')
        return payload.data
      })
      .then(data => { if (active) setPost(data) })
      .catch(err => { if (active) setError(err.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [router.isReady, router.query.slug])

  const content = String(post?.content_html || '').replace(/<\/?(p|div|br|h[1-6]|li|ul|ol)[^>]*>/gi, '\n').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")

  return (
    <>
      <Head>{post && <><title>{post.title} | Blog Signal-Moi</title><meta name="description" content={post.excerpt || post.title}/><meta property="og:title" content={post.title}/><meta property="og:description" content={post.excerpt || post.title}/>{post.featured_image && <meta property="og:image" content={post.featured_image.startsWith('http') ? post.featured_image : `${API_BASE}${post.featured_image}`}/>}</>}</Head>
      <main className="min-h-screen bg-slate-50 pb-16 pt-24">
        <article className="mx-auto max-w-4xl px-4 sm:px-6">
          <Link href="/blog" className="font-bold text-emerald-700 hover:text-emerald-900">← Tous les articles</Link>
          {loading ? <div className="mt-8 h-96 animate-pulse rounded-3xl bg-white"/> : error ? <div role="alert" className="mt-8 rounded-2xl border border-amber-200 bg-white p-10 text-center"><h1 className="text-2xl font-black text-slate-900">Article indisponible</h1><p className="mt-3 text-slate-600">{error}</p><Link href="/blog" className="mt-6 inline-flex rounded-xl bg-emerald-700 px-5 py-3 font-bold text-white">Retour au blog</Link></div> : post && <><header className="mt-6 overflow-hidden rounded-3xl bg-white shadow-sm">{post.featured_image ? <img src={post.featured_image.startsWith('http') ? post.featured_image : `${API_BASE}${post.featured_image}`} alt="" className="max-h-[460px] w-full object-cover"/> : <div className="flex h-48 items-center justify-center bg-gradient-to-br from-emerald-100 to-teal-200 text-5xl">📰</div>}<div className="p-6 sm:p-10"><div className="flex flex-wrap items-center gap-3"><p className="text-sm font-bold uppercase tracking-wider text-emerald-700">{post.published_at ? new Date(post.published_at).toLocaleDateString('fr-FR',{day:'numeric',month:'long',year:'numeric'}) : ''}</p><span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">{post.category || 'Actualités'}</span></div><h1 className="mt-3 text-3xl font-black leading-tight text-slate-950 sm:text-5xl">{post.title}</h1>{post.excerpt && <p className="mt-5 text-lg leading-8 text-slate-600">{post.excerpt}</p>}</div></header><div className="mt-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10"><div className="whitespace-pre-wrap break-words text-base leading-8 text-slate-700">{content}</div></div><div className="mt-8 rounded-3xl bg-emerald-950 p-7 text-white sm:p-9"><h2 className="text-2xl font-black">Une initiative à partager ?</h2><p className="mt-2 text-emerald-100">Participez à la vie de votre communauté avec Signal-Moi.</p><Link href="/" className="mt-5 inline-flex rounded-xl bg-emerald-400 px-5 py-3 font-bold text-emerald-950">Découvrir Signal-Moi</Link></div></>}
        </article>
      </main>
    </>
  )
}
