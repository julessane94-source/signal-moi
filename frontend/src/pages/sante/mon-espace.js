import {useCallback,useEffect,useState} from 'react'
import Head from 'next/head'
import Link from 'next/link'
import {useAuth} from '../../context/AuthContext'
import {API_BASE} from '../../config/api'

const statusLabel={nouveau:'Reçu',en_verification:'En vérification',transmis:'Transmis',en_cours:'En cours',resolu:'Résolu',rejete:'Clôturé'}
const categoryLabel={acces_soins:'Accès aux soins',equipement:'Équipements',hygiene:'Hygiène',eau_assainissement:'Eau et assainissement',rupture_service:'Interruption de service',prevention:'Prévention',autre:'Autre'}
export default function MonEspaceSante(){
 const {user,loading}=useAuth()
 const [reports,setReports]=useState([]),[campaigns,setCampaigns]=useState([]),[facilities,setFacilities]=useState([])
 const [busy,setBusy]=useState(false),[error,setError]=useState('')
 const load=useCallback(async()=>{
  const token=typeof window!=='undefined'?localStorage.getItem('token'):null
  if(!token)return
  setBusy(true);setError('')
  try{
   const headers={Authorization:'Bearer '+token}
   const [mine,camps,places]=await Promise.all([
    fetch(API_BASE+'/api/health/reports/mine',{headers}),
    fetch(API_BASE+'/api/health/campaigns'),
    fetch(API_BASE+'/api/health/facilities?limit=200')
   ])
   const [md,cd,pd]=await Promise.all([mine.json(),camps.json(),places.json()])
   if(!mine.ok)throw new Error(md.error||'Historique indisponible.')
   setReports(md.reports||[]);setCampaigns(cd.campaigns||[]);setFacilities(pd.facilities||[])
  }catch(e){setError(e.message||'Chargement impossible.')}finally{setBusy(false)}
 },[])
 useEffect(()=>{if(user)load()},[user,load])
 if(loading)return <main className="min-h-screen px-4 pt-32 text-center">Chargement de votre espace…</main>
 if(!user)return <main className="min-h-screen px-4 pt-32 text-center"><h1 className="text-2xl font-black">Connectez-vous pour accéder à votre espace Santé</h1><Link href="/login" className="mt-4 inline-flex rounded-xl bg-[#45264f] px-5 py-3 font-bold text-white">Se connecter</Link></main>
 return <><Head><title>Mon espace Santé | Signal-Moi</title><meta name="description" content="Suivez vos contributions citoyennes et les informations de santé de votre commune."/></Head>
 <main className="min-h-screen bg-[#faf7fb] px-4 pb-16 pt-28 text-slate-900"><div className="mx-auto max-w-6xl">
  <header className="rounded-3xl bg-[#35163D] p-6 text-white sm:p-9"><p className="text-xs font-bold uppercase tracking-[.18em] text-fuchsia-200">Signal-Moi Santé · Espace citoyen</p><h1 className="mt-2 text-3xl font-black sm:text-4xl">Bonjour {user.prenom||'et bienvenue'}</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-fuchsia-50">Retrouvez vos signalements communautaires, les campagnes de prévention et les structures sanitaires publiées.</p><div className="mt-5 flex flex-wrap gap-3"><Link href="/sante" className="rounded-xl bg-white px-4 py-2.5 text-sm font-extrabold text-[#35163D]">Explorer l’annuaire Santé</Link><Link href="/sante#signaler" className="rounded-xl border border-white/40 px-4 py-2.5 text-sm font-bold text-white">Faire un signalement collectif</Link></div></header>
  {error&&<p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  <div className="mt-6 grid gap-4 sm:grid-cols-3">{[['Mes signalements',reports.length],['Campagnes publiées',campaigns.length],['Structures référencées',facilities.length]].map(([label,value])=><article key={label} className="rounded-2xl border border-[#eadfeb] bg-white p-5"><p className="text-sm text-slate-500">{label}</p><p className="mt-2 text-3xl font-black text-[#45264f]">{value}</p></article>)}</div>
  <section className="mt-7 rounded-2xl border border-[#eadfeb] bg-white p-5 sm:p-7"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-black">Mon historique de signalements</h2><p className="mt-1 text-sm text-slate-500">Uniquement les signalements communautaires envoyés depuis votre compte.</p></div><button onClick={load} disabled={busy} className="rounded-xl border px-4 py-2 text-sm font-bold disabled:opacity-50">{busy?'Actualisation…':'Actualiser'}</button></div>
   {reports.length?<div className="mt-4 space-y-3">{reports.map(r=><article key={r.id} className="rounded-xl border border-slate-200 p-4"><div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-xs font-bold uppercase text-[#704b79]">{categoryLabel[r.category]||r.category}</p><h3 className="mt-1 font-extrabold">{r.title}</h3></div><span className="rounded-full bg-[#f4edf6] px-3 py-1 text-xs font-bold text-[#45264f]">{statusLabel[r.status]||r.status}</span></div><p className="mt-2 text-sm text-slate-600">{r.commune}{r.locality?' · '+r.locality:''} · {new Date(r.created_at).toLocaleDateString('fr-FR')}</p>{r.resolution_note&&<p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">Retour : {r.resolution_note}</p>}</article>)}</div>:<p className="mt-5 rounded-xl bg-slate-50 p-5 text-sm text-slate-600">Vous n’avez pas encore envoyé de signalement communautaire.</p>}
  </section>
  <section className="mt-7 grid gap-4 md:grid-cols-2"><article className="rounded-2xl border border-[#eadfeb] bg-white p-5"><h2 className="font-black">Campagnes de prévention</h2><p className="mt-1 text-sm text-slate-500">Activités de sensibilisation, dépistage, vaccination et nutrition.</p>{campaigns.slice(0,4).map(c=><div key={c.id} className="mt-3 border-t pt-3"><p className="font-bold">{c.title}</p><p className="text-xs text-slate-500">{c.commune}{c.starts_at?' · '+new Date(c.starts_at).toLocaleDateString('fr-FR'):''}</p></div>)}{!campaigns.length&&<p className="mt-4 text-sm text-slate-500">Aucune campagne publiée pour le moment.</p>}</article><article className="rounded-2xl border border-[#eadfeb] bg-white p-5"><h2 className="font-black">Accès rapide</h2><div className="mt-4 grid gap-2"><Link href="/sante" className="rounded-xl bg-[#f5eef7] p-3 text-sm font-bold text-[#45264f]">Trouver un poste de santé ou une pharmacie →</Link><Link href="/sante" className="rounded-xl bg-[#f5eef7] p-3 text-sm font-bold text-[#45264f]">Consulter la carte sanitaire →</Link><Link href="/sante/espace" className="rounded-xl border p-3 text-sm font-bold text-slate-700">Espace équipes Santé (comptes habilités) →</Link></div></article></section>
  <p className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-900"><strong>Protection des données :</strong> cet espace ne contient aucun dossier médical individuel, diagnostic, ordonnance ni résultat d’examen. Il sert uniquement au suivi des problèmes collectifs des services de santé.</p>
 </div></main></>
}
