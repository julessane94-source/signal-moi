import { useEffect, useState } from 'react'
import Head from 'next/head'
import Link from 'next/link'
import { API_BASE } from '../../config/api'

const categories = [
  ['achat_voix', 'Achat ou tentative d’achat de voix'],
  ['intimidation', 'Intimidation ou menace'],
  ['violence', 'Violence ou harcèlement lié au contexte électoral'],
  ['entrave_participation', 'Entrave à la participation des femmes'],
  ['acces_bureau_vote', 'Difficulté d’accès à un bureau de vote'],
  ['desinformation', 'Fausse information ou fausse consigne'],
  ['pression', 'Pression exercée sur une électrice'],
  ['autre', 'Autre fait à examiner']
]
const statusLabels = { recu:'Reçu', verification:'En vérification', confirme:'Fait confirmé', non_confirme:'Non confirmé', transmis:'Transmis à un organisme compétent', clos:'Clos' }

export default function ElectionsFemmes() {
  const [form, setForm] = useState({ category:'entrave_participation', commune:'', location_description:'', incident_date:'', details:'' })
  const [reference, setReference] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [token, setToken] = useState('')
  const [role, setRole] = useState('')
  const [reports, setReports] = useState([])
  const [tab, setTab] = useState('agir')
  const [status, setStatus] = useState({})
  const canReview = ['admin','administrateur','coordinateur_electoral','responsable_elections','observateur_electoral'].includes(role)

  useEffect(() => {
    if (typeof window === 'undefined') return
    setToken(localStorage.getItem('token') || '')
    try { setRole(String(JSON.parse(localStorage.getItem('user') || '{}').role || '').toLowerCase()) } catch (_) {}
  }, [])

  const send = async (event) => {
    event.preventDefault()
    setBusy(true); setNotice(''); setReference('')
    try {
      const response = await fetch(API_BASE + '/api/women/elections/reports', {
        method:'POST', headers:{'Content-Type':'application/json', ...(token ? {Authorization:'Bearer '+token} : {})},
        body:JSON.stringify(form)
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Envoi impossible.')
      setReference(data.reference_code); setNotice(data.message)
      setForm({ category:'entrave_participation', commune:'', location_description:'', incident_date:'', details:'' })
    } catch (error) { setNotice(error.message) } finally { setBusy(false) }
  }

  const loadReports = async () => {
    const response = await fetch(API_BASE + '/api/women/elections/reports', {headers:{Authorization:'Bearer '+token}})
    const data = await response.json()
    if (!response.ok) throw new Error(data.error || 'Accès refusé.')
    setReports(data)
  }
  const update = async (id) => {
    const response = await fetch(API_BASE + '/api/women/elections/reports/' + id, {
      method:'PATCH', headers:{'Content-Type':'application/json', Authorization:'Bearer '+token},
      body:JSON.stringify({status:status[id] || 'verification'})
    })
    const data = await response.json()
    if (!response.ok) { setNotice(data.error || 'Mise à jour impossible.'); return }
    setNotice('Statut mis à jour.'); await loadReports()
  }

  return <>
    <Head><title>Femmes, citoyenneté et élections | Signal-Moi</title><meta name="description" content="Information civique, participation des femmes et signalement citoyen neutre."/></Head>
    <main className="women-elections-page min-h-screen bg-slate-50 px-4 pb-16 pt-24 text-slate-900">
      <div className="mx-auto max-w-6xl">
        <Link href="/voix-des-femmes"><a className="text-sm font-bold text-[#62406c]">← Retour à Voix des femmes</a></Link>
        <header className="mt-4 rounded-3xl bg-[#321b3c] p-7 text-white sm:p-10">
          <p className="text-xs font-bold uppercase tracking-widest text-fuchsia-200">Signal-Moi • Participation citoyenne</p>
          <h1 className="mt-3 text-3xl font-black sm:text-4xl">Femmes, citoyenneté et élections</h1>
          <p className="mt-3 max-w-3xl leading-7 text-fuchsia-50">S’informer, participer, observer les faits et contribuer à des élections apaisées. Un espace indépendant, non partisan et ouvert à toutes et tous.</p>
        </header>
        <section className="mt-7 grid gap-4 md:grid-cols-3">
          {[
            ['S’informer','Comprendre les étapes du processus électoral, les droits et les devoirs des électrices.'],
            ['Sensibiliser','Organiser des échanges communautaires, partager des informations vérifiées et lutter contre les rumeurs.'],
            ['Observer','Décrire des faits précis sans perturber le vote et dans le respect des règles d’accréditation.']
          ].map(([title,body])=><article key={title} className="rounded-2xl border bg-white p-5"><h2 className="font-extrabold text-[#45264f]">{title}</h2><p className="mt-2 text-sm leading-6 text-slate-600">{body}</p></article>)}
        </section>
        <section className="mt-7 rounded-2xl border bg-white p-5 sm:p-7">
          <h2 className="text-2xl font-black">Agir dans sa commune</h2>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {[
              ['Causeries citoyennes','Préparer des séances d’information accessibles aux femmes, jeunes et personnes peu alphabétisées.'],
              ['Information multilingue','Relayer des contenus vérifiés en français et dans les langues locales.'],
              ['Participation inclusive','Signaler les obstacles à la participation, sans collecter de listes d’opinions ou d’intentions de vote.'],
              ['Observation responsable','Ne pas entrer dans un bureau de vote ni intervenir sans accréditation ou autorisation requise.']
            ].map(([title,body])=><div key={title} className="rounded-xl bg-slate-50 p-4"><h3 className="font-bold">{title}</h3><p className="mt-1 text-sm leading-6 text-slate-600">{body}</p></div>)}
          </div>
        </section>
        <section className="mt-7 grid gap-6 lg:grid-cols-[1.1fr_.9fr]">
          <form onSubmit={send} className="rounded-2xl border bg-white p-5 sm:p-7">
            <h2 className="text-2xl font-black">Signaler un fait électoral</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">Décrivez uniquement ce que vous avez personnellement observé ou ce qui vous a été rapporté, en le précisant. Ne publiez aucun nom ni donnée personnelle. Le signalement est confidentiel et n’est pas une preuve établie.</p>
            <label className="mt-5 grid gap-1 text-sm font-semibold">Type de fait<select required className="rounded-xl border p-3" value={form.category} onChange={e=>setForm({...form,category:e.target.value})}>{categories.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
            <label className="mt-3 grid gap-1 text-sm font-semibold">Commune<input required maxLength={120} className="rounded-xl border p-3" value={form.commune} onChange={e=>setForm({...form,commune:e.target.value})}/></label>
            <label className="mt-3 grid gap-1 text-sm font-semibold">Lieu approximatif (facultatif)<input maxLength={300} className="rounded-xl border p-3" value={form.location_description} onChange={e=>setForm({...form,location_description:e.target.value})}/></label>
            <label className="mt-3 grid gap-1 text-sm font-semibold">Date du fait (facultatif)<input type="date" className="rounded-xl border p-3" value={form.incident_date} onChange={e=>setForm({...form,incident_date:e.target.value})}/></label>
            <label className="mt-3 grid gap-1 text-sm font-semibold">Description factuelle<textarea required minLength={20} maxLength={4000} rows={6} className="rounded-xl border p-3" value={form.details} onChange={e=>setForm({...form,details:e.target.value})} placeholder="Que s’est-il passé ? Quand ? Où ? Distinguez les faits observés des propos rapportés."/></label>
            <button disabled={busy} className="mt-5 rounded-xl bg-[#45264f] px-5 py-3 font-bold text-white disabled:opacity-50">{busy?'Transmission…':'Envoyer de manière confidentielle'}</button>
            {notice&&<p role="status" className="mt-4 text-sm font-semibold text-[#45264f]">{notice}</p>}
            {reference&&<p className="mt-2 rounded-xl bg-emerald-50 p-3 text-sm font-bold text-emerald-900">Référence à conserver : {reference}</p>}
          </form>
          <aside className="h-fit rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm leading-6 text-amber-950">
            <h3 className="font-extrabold">Sécurité et neutralité</h3>
            <ul className="mt-2 list-disc space-y-2 pl-5">
              <li>Ne vous exposez pas et ne confrontez personne.</li>
              <li>Ce canal ne remplace pas les services d’urgence, la police, la justice ou les autorités électorales.</li>
              <li>Les observatrices ne peuvent exercer dans un bureau de vote que dans le cadre des autorisations applicables.</li>
              <li>Les informations reçues sont vérifiées avant toute qualification ou transmission.</li>
              <li>Aucune préférence politique, intention de vote ou appartenance partisane n’est demandée.</li>
            </ul>
          </aside>
        </section>
        {canReview&&<section className="mt-8 rounded-2xl border bg-white p-5 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-2xl font-black">Cellule de vérification</h2><p className="mt-1 text-sm text-slate-500">Espace privé réservé aux rôles autorisés par le serveur.</p></div><button onClick={()=>loadReports().catch(e=>setNotice(e.message))} className="rounded-xl border px-4 py-2 text-sm font-bold">Charger les dossiers</button></div>
          <div className="mt-4 grid gap-3">{reports.map(report=><article key={report.id} className="rounded-xl border p-4"><div className="flex flex-wrap justify-between gap-2"><strong>{report.reference_code} • {categories.find(x=>x[0]===report.category)?.[1] || report.category}</strong><span className="text-xs text-slate-500">{statusLabels[report.status] || report.status}</span></div><p className="mt-1 text-sm text-slate-500">{report.commune}{report.location_description?' • '+report.location_description:''}</p><p className="mt-3 whitespace-pre-wrap text-sm leading-6">{report.details}</p><div className="mt-3 flex flex-wrap gap-2"><select aria-label="Statut du dossier" className="rounded-lg border p-2 text-sm" value={status[report.id] || report.status} onChange={e=>setStatus({...status,[report.id]:e.target.value})}>{Object.entries(statusLabels).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select><button onClick={()=>update(report.id)} className="rounded-lg bg-[#45264f] px-3 py-2 text-sm font-bold text-white">Enregistrer</button></div></article>)}</div>
          {!reports.length&&<p className="mt-4 text-sm text-slate-500">Aucun dossier chargé.</p>}
        </section>}
        <p className="mt-8 rounded-2xl bg-fuchsia-50 p-5 text-sm leading-6 text-fuchsia-950"><strong>Important :</strong> Signal-Moi est un outil citoyen indépendant. Il ne remplace pas les institutions chargées de l’organisation et du contrôle des élections. Les résultats officiels ne sont pas collectés ni publiés par ce formulaire.</p>
      </div>
    </main>
  </>
}