import Link from 'next/link'
import { API_BASE } from '../config/api'

export default function BlogCard({ icon, title, excerpt, date, author, href, image, category }) {
  const imageUrl = image ? (image.startsWith('http') ? image : `${API_BASE}${image}`) : null
  return (
    <article className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl">
      {imageUrl ? <img src={imageUrl} alt="" loading="lazy" className="h-44 w-full object-cover"/> : <div className="flex h-44 items-center justify-center bg-gradient-to-br from-emerald-100 to-teal-200 text-4xl">{icon || '📰'}</div>}
      <div className="p-5">
        <div className="flex flex-wrap items-center gap-2"><p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">{date}</p>{category && <span className="rounded-full bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-800">{category}</span>}</div>
        <h3 className="mt-2 text-lg font-bold leading-snug text-slate-950">{title}</h3>
        <p className="mt-2 line-clamp-3 text-sm leading-6 text-slate-600">{excerpt}</p>
        <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <span className="text-xs text-slate-500">{author}</span>
          <Link href={href} className="shrink-0 font-semibold text-emerald-700 hover:text-emerald-900">Lire l’article →</Link>
        </div>
      </div>
    </article>
  )
}
