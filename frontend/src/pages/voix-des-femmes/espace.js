import {useCallback,useEffect,useState} from 'react'
import Head from 'next/head'
import Link from 'next/link'
import {useAuth} from '../../context/AuthContext'
import {API_BASE} from '../../config/api'

const statusLabel={reçue:'Reçue',en_examen:'En examen',retenue:'Retenue',transmise:'Transmise',rejetee:'Non retenue'}
const themes=['Santé','Éducation','Eau et assainissement','Environnement','Autonomisation économique','Sécurité et protection','Participation citoyenne','Infrastructures','Autre']
export default function EspaceVoixFemmes(){
 const {user,loading}=useAuth()
 const [consultations,setConsultations]=useState([]),[mine,setMine]=useState([]),[selected,setSelected]=useState('')
 const [form,setForm]=useState({contribution_type:'individuelle',organization_name:'',display_name:'',title:'',body:'',is_public:false})
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[error,setError]=useState(''),[indicators,setIndicators]=useState(null)
 const load=useCallback(async()=>{
  const token=typeof window!=='undefined'?localStorage.getItem('token'):null
  if(!token)return
  setBusy(true);setError('')
  try{
   const headers={Authorization:'Bearer '+token}
   const teamRoles=['representante','facilitatrice','moderatrice','point_focal_voix_femmes','responsable_national_voix_femmes','admin','administrateur']; const isTeam=teamRoles.includes(String(user?.role||'').toLowerCase()); const requests=[fetch(API_BASE+'/api/women/consultations'),fetch(API_BASE+'/api/women/my/contributions',{headers})]; if(isTeam)requests.push(fetch(API_BASE+'/api/women/dashboard/indicators',{headers})); const [c,m,stats]=await Promise.all(requests)
   const [cd,md,sd]=await Promise.all([c.json(),m.json(),stats?stats.json():Promise.resolve(null)])
   if(!c.ok)throw new Error(cd.error||'Consultations indisponibles.')
   if(!m.ok)throw new Error(md.error||'Votre historique est indisponible.')
   setConsultations(Array.isArray(cd)?cd:[]);setMine(Array.isArray(md)?md:[]);if(stats?.ok)setIndicators(sd)
   if(!selected&&Array.isArray(cd)&&cd.length)setSelected(cd.find(x=>x.status==='ouverte')?.id||cd[0].id)
  }catch(e){setError(e.message||'Chargement impossible.')}finally{setBusy(false)}
 },[selected,user])
 useEffect(()=>{if(user)load()},[user,load])
 const submit=async e=>{
  e.preventDefault();if(!selected){setError('Choisissez une consultation ouverte.');return}
  setBusy(true);setError('');setNotice('')
  try{
   const token=localStorage.getItem('token')
   const r=await fetch(API_BASE+'/api/women/consultations/'+selected+'/contributions',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(form)})
   const d=await r.json();if(!r.ok)throw new Error(d.error||'Contribution impossible.')
   setNotice(d.message||'Votre contribution a été enregistrée.')
   setForm({contribution_type:'individuelle',organization_name:'',display_name:'',title:'',body:'',is_public:false})
   await load()
  }catch(e){setError(e.message)}finally{setBusy(false)}
 }
 if(loading)return <main className="min-h-screen px-4 pt-32 text-center">Chargement de votre espace…</main>
 if(!user)return <main className="min-h-screen px-4 pt-32 text-center"><h1 className="text-2xl font-black">Connectez-vous pour accéder à votre espace citoyen</h1><Link href="/login" className="mt-4 inline-flex rounded-xl bg-[#45264f] px-5 py-3 font-bold text-white">Se connecter</Link></main>
 const open=consultations.filter(c=>c.status==='ouverte')
 const role=String(user.role||'citoyen').toLowerCase()
 const roleTitles={participante:'Espace participante',representante:'Espace représentante',facilitatrice:'Espace facilitatrice',moderatrice:'Espace modération',point_focal_voix_femmes:'Coordination locale',responsable_national_voix_femmes:'Supervision nationale',admin:'Administration',administrateur:'Administration'}
 const team=['representante','facilitatrice','moderatrice','point_focal_voix_femmes','responsable_national_voix_femmes','admin','administrateur'].includes(role)
 const roleDescription={participante:'Participez aux consultations, choisissez si votre contribution peut être publiée et suivez son traitement.',representante:'Suivez les priorités exprimées dans votre commune et contribuez au dialogue avec les acteurs locaux.',facilitatrice:'Préparez et accompagnez les consultations citoyennes et l’expression collective des participantes.',moderatrice:'Veillez à la qualité des contributions et à leur publication dans le respect des choix de confidentialité.',point_focal_voix_femmes:'Coordonnez les consultations et le suivi des engagements dans votre commune.',responsable_national_voix_femmes:'Suivez les indicateurs agrégés à l’échelle nationale et la progression des consultations.',admin:'Administration et supervision de la plateforme Voix des femmes.',administrateur:'Administration et supervision de la plateforme Voix des femmes.'}[role]||'Contribuez aux consultations et suivez vos propositions.'
 return <><Head><title>Mon espace | Voix des femmes · Signal-Moi</title><meta name="description" content="Participez aux consultations citoyennes et suivez vos propositions."/></Head>
 <main className="min-h-screen bg-[#faf7fb] px-4 pb-16 pt-28 text-slate-900"><div className="mx-auto max-w-6xl">
  <header className="rounded-3xl bg-[#321b3c] p-6 text-white sm:p-9"><p className="text-xs font-bold uppercase tracking-[.18em] text-fuchsia-200">Signal-Moi · Participation des femmes</p><h1 className="mt-2 text-3xl font-black sm:text-4xl">{roleTitles[role]||'Mon espace Voix des femmes'}</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-fuchsia-50">{roleDescription}</p><div className="mt-5 flex flex-wrap gap-3"><Link href="/voix-des-femmes" className="rounded-xl bg-white px-4 py-2.5 text-sm font-extrabold text-[#321b3c]">Découvrir le programme</Link><Link href="/voix-des-femmes/reseau" className="rounded-xl border border-white/40 px-4 py-2.5 text-sm font-bold text-white">Réseau et accompagnement</Link></div></header>
  {error&&<p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}{notice&&<p role="status" className="mt-5 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900">{notice}</p>}
  {team&&<section className="mt-6 rounded-2xl border border-[#eadfeb] bg-white p-5"><div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-xl font-black">Tableau de suivi de l’équipe</h2><p className="mt-1 text-sm text-slate-600">Périmètre : {indicators?.scope||user.quartier||'à affecter'}</p></div><span className="rounded-full bg-[#f4edf6] px-3 py-1 text-xs font-bold text-[#45264f]">{roleTitles[role]||role}</span></div>{indicators?.byCommune?.length?<div className="mt-4 grid gap-3 sm:grid-cols-3">{indicators.byCommune.map(x=><article key={x.commune} className="rounded-xl bg-[#faf7fb] p-4"><p className="font-bold">{x.commune}</p><p className="mt-2 text-sm text-slate-600">{x.consultations} consultations · {x.public_contributions} contributions publiques · {x.contributions_transmitted} transmises</p></article>)}</div>:<p className="mt-4 text-sm text-slate-600">Aucun indicateur disponible pour ce périmètre, ou commune à affecter au compte.</p>}<p className="mt-3 text-xs text-slate-500">Les indicateurs sont agrégés. Les contributions privées ne sont pas affichées dans ce tableau.</p></section>}
  <div className="mt-6 grid gap-4 sm:grid-cols-3">{[['Consultations ouvertes',open.length],['Mes contributions',mine.length],['Transmises aux décideurs',mine.filter(x=>x.status==='transmise').length]].map(([label,value])=><article key={label} className="rounded-2xl border border-[#eadfeb] bg-white p-5"><p className="text-sm text-slate-500">{label}</p><p className="mt-2 text-3xl font-black text-[#45264f]">{value}</p></article>)}</div>
  <section className="mt-7 grid gap-6 lg:grid-cols-[1fr_1fr]">
   <form onSubmit={submit} className="rounded-2xl border border-[#eadfeb] bg-white p-5 sm:p-7"><h2 className="text-xl font-black">Déposer une proposition</h2><p className="mt-1 text-sm text-slate-500">Choisissez une consultation ouverte. Vous pouvez contribuer à titre individuel ou collectif.</p>
    <label className="mt-4 grid gap-1 text-sm font-semibold">Consultation<select required className="rounded-xl border p-3" value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Sélectionner une consultation</option>{open.map(c=><option key={c.id} value={c.id}>{c.title} · {c.commune}</option>)}</select></label>
    <label className="mt-3 grid gap-1 text-sm font-semibold">Type de contribution<select className="rounded-xl border p-3" value={form.contribution_type} onChange={e=>setForm({...form,contribution_type:e.target.value})}><option value="individuelle">Individuelle</option><option value="collective">Au nom d’une organisation</option></select></label>
    {form.contribution_type==='collective'&&<label className="mt-3 grid gap-1 text-sm font-semibold">Nom de l’organisation<input required className="rounded-xl border p-3" value={form.organization_name} onChange={e=>setForm({...form,organization_name:e.target.value})}/></label>}
    <label className="mt-3 grid gap-1 text-sm font-semibold">Nom public (facultatif)<input maxLength={100} className="rounded-xl border p-3" placeholder="Laisser vide pour ne pas afficher votre nom" value={form.display_name} onChange={e=>setForm({...form,display_name:e.target.value})}/></label>
    <label className="mt-3 grid gap-1 text-sm font-semibold">Titre de la proposition<input required maxLength={220} className="rounded-xl border p-3" value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label>
    <label className="mt-3 grid gap-1 text-sm font-semibold">Votre proposition<textarea required minLength={10} maxLength={4000} rows={6} className="rounded-xl border p-3" value={form.body} onChange={e=>setForm({...form,body:e.target.value})}/></label>
    <label className="mt-4 flex items-start gap-2 text-sm"><input type="checkbox" checked={form.is_public} onChange={e=>setForm({...form,is_public:e.target.checked})}/>J’autorise la publication de cette contribution après modération. Sinon, elle reste non publique.</label>
    <button disabled={busy||!open.length} className="mt-5 w-full rounded-xl bg-[#45264f] px-5 py-3 font-bold text-white disabled:opacity-50">{busy?'Enregistrement…':'Envoyer ma contribution'}</button>
   </form>
   <section className="rounded-2xl border border-[#eadfeb] bg-white p-5 sm:p-7"><div className="flex items-center justify-between gap-3"><div><h2 className="text-xl font-black">Mes contributions</h2><p className="mt-1 text-sm text-slate-500">Votre historique privé et l’état de traitement.</p></div><button onClick={load} disabled={busy} className="rounded-xl border px-3 py-2 text-xs font-bold">Actualiser</button></div>
    <div className="mt-4 space-y-3">{mine.map(x=><article key={x.id} className="rounded-xl border p-4"><div className="flex flex-wrap justify-between gap-2"><strong className="text-sm">{x.title}</strong><span className="rounded-full bg-[#f5eef7] px-3 py-1 text-xs font-bold text-[#45264f]">{statusLabel[x.status]||x.status}</span></div><p className="mt-1 text-xs text-slate-500">{x.consultation_title} · {x.commune} · {new Date(x.created_at).toLocaleDateString('fr-FR')}</p><p className="mt-3 line-clamp-4 whitespace-pre-wrap text-sm leading-6 text-slate-700">{x.body}</p><p className="mt-2 text-xs text-slate-500">{x.is_public?'Publication autorisée':'Contribution non publique'}</p></article>)}</div>
    {!mine.length&&<p className="mt-4 rounded-xl bg-slate-50 p-5 text-sm text-slate-600">Vous n’avez pas encore participé à une consultation.</p>}
   </section>
  </section>
  <section className="mt-7 rounded-2xl border border-[#eadfeb] bg-white p-5 sm:p-7"><h2 className="text-xl font-black">Consultations et priorités collectives</h2><div className="mt-4 grid gap-3 md:grid-cols-2">{consultations.map(c=><article key={c.id} className="rounded-xl border p-4"><div className="flex flex-wrap justify-between gap-2"><span className="text-xs font-bold uppercase text-[#704b79]">{c.theme}</span><span className="text-xs font-bold text-slate-500">{c.status==='ouverte'?'Ouverte':c.status}</span></div><h3 className="mt-2 font-extrabold">{c.title}</h3><p className="mt-1 text-sm text-slate-600">{c.description}</p><p className="mt-3 text-xs text-slate-500">{c.commune} · {c.contribution_count||0} contribution(s) publique(s)</p></article>)}</div>{!consultations.length&&<p className="mt-4 text-sm text-slate-500">Aucune consultation publiée actuellement.</p>}</section>
  <p className="mt-6 rounded-xl border border-fuchsia-200 bg-fuchsia-50 p-4 text-xs leading-5 text-fuchsia-950">Vos contributions sont rattachées à votre compte. Le nom public et la publication sont facultatifs. Les statistiques affichées sont agrégées et ne prétendent pas mesurer la représentativité de toutes les femmes.</p>
 </div></main></>
}
