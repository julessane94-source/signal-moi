import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/router'
import Head from 'next/head'
import { useAuth } from '../../context/AuthContext'
import { API_BASE } from '../../config/api'

const categories = ['Actualités', 'Guides', 'Tutoriels', 'Témoignages', 'Environnement', 'Sécurité', 'Initiatives locales']
const emptyForm = { title: '', excerpt: '', category: 'Actualités', content_html: '', published: false }

export default function AdminBlog() {
  const { user, loading } = useAuth()
  const router = useRouter()
  const [posts, setPosts] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState(null)
  const [featured, setFeatured] = useState(null)
  const [busy, setBusy] = useState(false)
  const [loadingPosts, setLoadingPosts] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const token = () => typeof window !== 'undefined' ? localStorage.getItem('token') : ''

  const loadPosts = async () => {
    setLoadingPosts(true)
    try {
      const response = await fetch(`${API_BASE}/api/posts/admin/all`, { headers: { Authorization: `Bearer ${token()}` } })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload.error || 'Impossible de charger les articles')
      setPosts(Array.isArray(payload.data) ? payload.data : [])
    } catch (err) { setError(err.message) }
    finally { setLoadingPosts(false) }
  }

  useEffect(() => {
    if (!loading && (!user || !['admin', 'administrateur'].includes(String(user.role || '').toLowerCase()))) router.replace('/')
    if (!loading && user && ['admin', 'administrateur'].includes(String(user.role || '').toLowerCase())) loadPosts()
  }, [user, loading])

  const reset = () => { setForm(emptyForm); setEditingId(null); setFeatured(null) }

  const editPost = (post) => {
    setEditingId(post.id)
    setForm({ title: post.title || '', excerpt: post.excerpt || '', category: post.category || 'Actualités', content_html: post.content_html || '', published: !!post.published })
    setFeatured(null)
    setNotice('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const savePost = async (event) => {
    event.preventDefault()
    setBusy(true); setError(''); setNotice('')
    try {
      const body = new FormData()
      body.append('title', form.title.trim())
      body.append('excerpt', form.excerpt.trim())
      body.append('category', form.category)
      body.append('content_html', form.content_html)
      body.append('published', String(form.published))
      if (featured) body.append('featured', featured)
      const response = await fetch(`${API_BASE}/api/posts${editingId ? `/${editingId}` : ''}`, {
        method: editingId ? 'PUT' : 'POST',
        headers: { Authorization: `Bearer ${token()}` },
        body
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload.error || 'Enregistrement impossible')
      setNotice(form.published ? 'Article publié avec succès.' : 'Brouillon enregistré.')
      reset()
      await loadPosts()
    } catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }

  const removePost = async (post) => {
    if (!window.confirm(`Supprimer définitivement « ${post.title} » ?`)) return
    try {
      const response = await fetch(`${API_BASE}/api/posts/${post.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token()}` } })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload.error || 'Suppression impossible')
      setNotice('Article supprimé.')
      await loadPosts()
    } catch (err) { setError(err.message) }
  }

  const togglePublish = async (post) => {
    const body = new FormData()
    body.append('title', post.title || '')
    body.append('excerpt', post.excerpt || '')
    body.append('category', post.category || 'Actualités')
    body.append('content_html', post.content_html || '')
    body.append('published', String(!post.published))
    try {
      const response = await fetch(`${API_BASE}/api/posts/${post.id}`, { method: 'PUT', headers: { Authorization: `Bearer ${token()}` }, body })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload.error || 'Modification impossible')
      setNotice(!post.published ? 'Article publié.' : 'Article remis en brouillon.')
      await loadPosts()
    } catch (err) { setError(err.message) }
  }

  if (loading || !user || !['admin', 'administrateur'].includes(String(user.role || '').toLowerCase())) return <div className="min-h-screen bg-slate-50 p-10 text-center">Chargement de l’espace d’administration…</div>

  return (
    <>
      <Head><title>Gestion du blog | Signal-Moi</title></Head>
      <main className="min-h-screen bg-slate-50 px-4 pb-16 pt-24">
        <div className="mx-auto max-w-6xl">
          <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
            <div><Link href="/admin/dashboard" className="text-sm font-bold text-emerald-700">← Retour à l’administration</Link><h1 className="mt-3 text-3xl font-black text-slate-950 sm:text-4xl">Gestion du blog</h1><p className="mt-2 text-slate-600">Rédigez, enregistrez vos brouillons et publiez les actualités de Signal-Moi.</p></div>
            <Link href="/blog" target="_blank" className="rounded-xl border border-slate-300 bg-white px-4 py-3 font-bold text-slate-800">Voir le blog ↗</Link>
          </div>

          {error && <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>}
          {notice && <div role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{notice}</div>}

          <section className="mb-8 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
            <div className="mb-6 flex items-center justify-between gap-3"><div><h2 className="text-xl font-black text-slate-950">{editingId ? 'Modifier un article' : 'Rédiger un article'}</h2><p className="mt-1 text-sm text-slate-500">Les champs marqués * sont obligatoires.</p></div>{editingId && <button type="button" onClick={reset} className="rounded-lg border px-3 py-2 text-sm font-semibold">Annuler</button>}</div>
            <form onSubmit={savePost} className="space-y-5">
              <label className="block"><span className="mb-2 block text-sm font-bold text-slate-700">Titre *</span><input required maxLength={180} value={form.title} onChange={e=>setForm({...form,title:e.target.value})} className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100" placeholder="Titre de votre article"/></label>
              <label className="block"><span className="mb-2 block text-sm font-bold text-slate-700">Résumé</span><textarea rows={2} maxLength={500} value={form.excerpt} onChange={e=>setForm({...form,excerpt:e.target.value})} className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-emerald-600" placeholder="Quelques lignes pour présenter l’article"/></label>
              <label className="block"><span className="mb-2 block text-sm font-bold text-slate-700">Catégorie</span><select value={form.category} onChange={e=>setForm({...form,category:e.target.value})} className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 outline-none focus:border-emerald-600">{categories.map(category=><option key={category} value={category}>{category}</option>)}</select></label>
              <label className="block"><span className="mb-2 block text-sm font-bold text-slate-700">Contenu de l’article *</span><textarea required rows={14} value={form.content_html} onChange={e=>setForm({...form,content_html:e.target.value})} className="w-full rounded-xl border border-slate-300 px-4 py-3 leading-7 outline-none focus:border-emerald-600" placeholder="Rédigez votre article ici. Séparez les paragraphes par une ligne vide."/><span className="mt-1 block text-xs text-slate-500">Le texte et les paragraphes seront affichés sur la page de l’article.</span></label>
              <label className="block"><span className="mb-2 block text-sm font-bold text-slate-700">Image de couverture</span><input type="file" accept="image/*" onChange={e=>setFeatured(e.target.files?.[0] || null)} className="block w-full rounded-xl border border-slate-300 p-3 text-sm"/>{featured && <p className="mt-2 text-xs text-emerald-700">{featured.name}</p>}</label>
              <label className="flex items-center gap-3 rounded-xl bg-slate-50 p-4"><input type="checkbox" checked={form.published} onChange={e=>setForm({...form,published:e.target.checked})} className="h-5 w-5 accent-emerald-600"/><span><strong className="block text-sm text-slate-900">Publier immédiatement</strong><span className="text-xs text-slate-500">Sinon, l’article sera conservé en brouillon et visible uniquement dans cet espace.</span></span></label>
              <div className="flex flex-wrap gap-3"><button disabled={busy} className="rounded-xl bg-emerald-700 px-6 py-3 font-bold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-60">{busy ? 'Enregistrement…' : editingId ? 'Enregistrer les modifications' : form.published ? 'Publier l’article' : 'Enregistrer le brouillon'}</button><button type="button" onClick={reset} className="rounded-xl border border-slate-300 px-5 py-3 font-semibold text-slate-700">Vider le formulaire</button></div>
            </form>
          </section>

          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-black text-slate-950">Articles enregistrés</h2><p className="text-sm text-slate-500">Articles publiés et brouillons.</p></div><button onClick={loadPosts} className="rounded-lg border px-4 py-2 text-sm font-bold">Actualiser</button></div>
            {loadingPosts ? <p className="py-8 text-center text-slate-500">Chargement des articles…</p> : posts.length === 0 ? <div className="rounded-2xl bg-slate-50 p-8 text-center text-slate-500">Aucun article pour le moment. Rédigez votre premier article ci-dessus.</div> : <div className="divide-y divide-slate-100">{posts.map(post=><article key={post.id} className="flex flex-col gap-4 py-5 sm:flex-row sm:items-center"><div className="h-20 w-28 shrink-0 overflow-hidden rounded-xl bg-slate-100">{typeof post.featured_image === 'string' && post.featured_image.trim() ? <img src={post.featured_image.startsWith('http') ? post.featured_image : `${API_BASE}${post.featured_image}`} alt="" className="h-full w-full object-cover" onError={e => { e.currentTarget.style.display = 'none' }} /> : <div className="flex h-full items-center justify-center text-2xl">📝</div>}</div><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><div><h3 className="font-bold text-slate-900">{post.title}</h3><p className="mt-1 text-xs font-semibold text-emerald-700">{post.category || 'Actualités'}</p></div><span className={post.published ? 'rounded-full bg-emerald-100 px-2 py-1 text-xs font-bold text-emerald-800' : 'rounded-full bg-amber-100 px-2 py-1 text-xs font-bold text-amber-800'}>{post.published ? 'Publié' : 'Brouillon'}</span></div><p className="mt-1 line-clamp-2 text-sm text-slate-500">{post.excerpt || 'Sans résumé'}</p>{post.published && <Link href={`/blog/${post.slug}`} target="_blank" className="mt-1 inline-block text-xs font-bold text-emerald-700">Ouvrir l’article ↗</Link>}</div><div className="flex flex-wrap gap-2"><button onClick={()=>editPost(post)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold">Modifier</button><button onClick={()=>togglePublish(post)} className="rounded-lg border border-emerald-300 px-3 py-2 text-sm font-semibold text-emerald-800">{post.published ? 'Dépublier' : 'Publier'}</button><button onClick={()=>removePost(post)} className="rounded-lg border border-red-200 px-3 py-2 text-sm font-semibold text-red-700">Supprimer</button></div></article>)}</div>}
          </section>
        </div>
      </main>
    </>
  )
}
