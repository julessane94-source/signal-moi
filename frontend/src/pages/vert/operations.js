import { useCallback, useEffect, useMemo, useState } from 'react'
import Head from 'next/head'
import Link from 'next/link'
import { useAuth } from '../../context/AuthContext'
import { API_BASE } from '../../config/api'

const ROLE_LABELS={admin:'Administration nationale',administrateur:'Administration nationale',environnement:'Responsable environnement',environnementaliste:'Environnementaliste',coordinateur_vert:'Coordinateur Vert',relais_vert:'Relais Vert'}
const STATUS_LABELS={a_faire:'À faire',en_cours:'En cours',soumise:'À vérifier',validee:'Validée',a_reprendre:'À reprendre',annulee:'Annulée'}
const PRIORITY_LABELS={basse:'Basse',normale:'Normale',haute:'Haute',urgente:'Urgente'}
const input='w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm text-slate-900'
const COORDINATORS=['admin','administrateur','environnement','coordinateur_vert']
const EXPERTS=['admin','administrateur','environnement','environnementaliste']

export default function VertOperations(){
 const {user,loading:authLoading}=useAuth()
 const role=String(user?.role||'').toLowerCase()
 const token=typeof window!=='undefined'?window.localStorage.getItem('token'):null
 const headers=useMemo(()=>token?{Authorization:`Bearer ${token}`}:{},[token])
 const [tasks,setTasks]=useState([]),[team,setTeam]=useState([]),[subscriptions,setSubscriptions]=useState([]),[forecast,setForecast]=useState(null)
 const [commune,setCommune]=useState(user?.quartier||''),[loading,setLoading]=useState(false),[saving,setSaving]=useState(false)
 const [error,setError]=useState(''),[notice,setNotice]=useState(''),[resultText,setResultText]=useState({}),[evidenceByTask,setEvidenceByTask]=useState({}),[evidencePreview,setEvidencePreview]=useState({}),[evidenceType,setEvidenceType]=useState({}),[gpsByTask,setGpsByTask]=useState({}),[validationNotes,setValidationNotes]=useState({})
 const [form,setForm]=useState({title:'',description:'',commune:user?.quartier||'',locality:'',assignedTo:'',priority:'normale',dueAt:''})
 const isVert=Boolean(ROLE_LABELS[role]),canAssign=COORDINATORS.includes(role),canVerify=EXPERTS.includes(role)
 const request=useCallback(async(path,options={})=>{
  const response=await fetch(`${API_BASE}/api/environmental${path}`,{...options,headers:{...headers,...(options.headers||{})}})
  let data={};try{data=await response.json()}catch{}
  if(!response.ok)throw new Error(data.error||`Erreur serveur (${response.status})`)
  return data
 },[headers])
 const load=useCallback(async()=>{
  if(!user||!token)return
  setLoading(true);setError('')
  try{
   const calls=[request('/climate/subscriptions')]
   if(isVert)calls.push(request('/tasks'))
   if(canAssign)calls.push(request('/team/assignable'))
   const values=await Promise.all(calls)
   setSubscriptions(values[0].subscriptions||[])
   if(isVert)setTasks(values[1]?.tasks||[])
   if(canAssign)setTeam(values[2]?.team||[])
  }catch(e){setError(e.message)}finally{setLoading(false)}
 },[user,token,isVert,canAssign,request])
 useEffect(()=>{load()},[load])
 useEffect(()=>{if(user?.quartier){setCommune(user.quartier);setForm(f=>({...f,commune:f.commune||user.quartier}))}},[user?.quartier])
 const loadForecast=async()=>{
  if(!commune.trim())return setError('Indiquez une commune pour consulter les prévisions.')
  setSaving(true);setError('')
  try{const data=await request('/climate/forecast?commune='+encodeURIComponent(commune.trim()));setForecast(data.forecast)}
  catch(e){setError(e.message)}finally{setSaving(false)}
 }
 const subscribe=async()=>{
  if(!commune.trim())return setError('Indiquez une commune.')
  setSaving(true);setError('');setNotice('')
  try{await request('/climate/subscriptions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({commune:commune.trim()})});setNotice('Les alertes climatiques sont activées pour '+commune+'.');await load()}
  catch(e){setError(e.message)}finally{setSaving(false)}
 }
 const unsubscribe=async(name)=>{
  try{await request('/climate/subscriptions/'+encodeURIComponent(name),{method:'DELETE'});setNotice('Abonnement désactivé.');await load()}
  catch(e){setError(e.message)}
 }
 const createTask=async(e)=>{
  e.preventDefault();setSaving(true);setError('');setNotice('')
  try{await request('/tasks',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...form,dueAt:form.dueAt||null})});setNotice('Mission créée et notification envoyée à l’agent.');setForm(f=>({...f,title:'',description:'',locality:'',assignedTo:'',dueAt:''}));await load()}
  catch(e){setError(e.message)}finally{setSaving(false)}
 }
 const captureLocation=(taskId)=>{if(!navigator.geolocation)return setError('La géolocalisation n’est pas disponible sur cet appareil.');navigator.geolocation.getCurrentPosition(pos=>{setGpsByTask(v=>({...v,[taskId]:{latitude:pos.coords.latitude,longitude:pos.coords.longitude}}));setNotice('Position GPS enregistrée pour cette mission.');},()=>setError('Position GPS non obtenue. Autorisez la localisation dans votre navigateur.'),{enableHighAccuracy:true,timeout:12000,maximumAge:60000})};
 const loadEvidence=async(taskId)=>{try{const data=await request('/tasks/'+taskId+'/evidence');setEvidenceByTask(v=>({...v,[taskId]:data.evidence||[]}));}catch(e){setError(e.message)}};
 const previewEvidence=async(task,item)=>{try{const response=await fetch(`${API_BASE}/api/environmental/tasks/${task.id}/evidence/${item.id}`,{headers});if(!response.ok)throw new Error('Lecture de la preuve impossible.');const blob=await response.blob();const dataUrl=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error('Lecture de l’image impossible.'));reader.readAsDataURL(blob)});setEvidencePreview(v=>({...v,[item.id]:dataUrl}));}catch(e){setError(e.message)}};
 const uploadEvidence=async(task,file)=>{if(!file)return;if(!['image/jpeg','image/png','image/webp'].includes(file.type))return setError('Format accepté : JPG, PNG ou WebP.');if(file.size>5*1024*1024)return setError('La photo doit faire 5 Mo maximum.');setSaving(true);setError('');setNotice('');try{const dataUrl=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error('Lecture du fichier impossible.'));reader.readAsDataURL(file)});const gps=gpsByTask[task.id]||{};await request('/tasks/'+task.id+'/evidence',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({evidenceType:evidenceType[task.id]||'apres',fileName:file.name,dataUrl,latitude:gps.latitude??null,longitude:gps.longitude??null})});await loadEvidence(task.id);setNotice('Preuve enregistrée avec succès.');}catch(e){setError(e.message)}finally{setSaving(false)}};
 const updateTask=async(task,status)=>{
  const summary=resultText[task.id]||''
  if(status==='soumise'&&!summary.trim())return setError('Ajoutez un compte rendu avant de soumettre la mission.')
  setSaving(true);setError('');setNotice('')
  try{await request('/tasks/'+task.id+'/status',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({status,resultSummary:summary,latitude:gpsByTask[task.id]?.latitude??null,longitude:gpsByTask[task.id]?.longitude??null,validationComment:validationNotes[task.id]||''})});setNotice('État de la mission synchronisé.');await load()}
  catch(e){setError(e.message)}finally{setSaving(false)}
 }
 if(authLoading)return <main className="min-h-screen p-8 text-slate-600">Chargement…</main>
 return <>
  <Head><title>Missions et climat | Signal-Moi Vert</title><meta name="description" content="Coordination des missions environnementales et alertes climatiques Signal-Moi."/></Head>
  <main className="min-h-screen bg-[#f1f7f3] px-4 pb-16 pt-28 sm:px-6 lg:px-8"><div className="mx-auto max-w-7xl">
   <div className="flex flex-wrap items-center justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-emerald-700">Coordination et prévention</p><h1 className="mt-2 text-3xl font-black text-slate-950">Missions & climat</h1><p className="mt-2 text-sm text-slate-600">{ROLE_LABELS[role]||'Espace citoyen'} · partage des tâches et vigilance météo.</p></div><Link href={isVert?'/vert/espace':'/'} className="rounded-xl border border-emerald-200 bg-white px-4 py-3 text-sm font-bold text-emerald-900">← Retour</Link></div>
   {error&&<p role="alert" className="mt-5 rounded-xl bg-rose-50 p-4 text-sm text-rose-800">{error}</p>}
   {notice&&<p role="status" className="mt-5 rounded-xl bg-emerald-100 p-4 text-sm text-emerald-900">{notice}</p>}
   <section className="mt-7 rounded-2xl border border-sky-100 bg-white p-5 shadow-sm sm:p-7">
    <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-wider text-sky-700">Service météo automatisé</p><h2 className="mt-1 text-2xl font-extrabold text-slate-950">Prévisions et alertes climatiques</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">Prévisions locales sur trois jours : pluie, vent et fortes chaleurs. Les alertes calculées ne remplacent pas les bulletins officiels de l’ANACIM.</p></div><span className="rounded-full bg-sky-50 px-3 py-2 text-xs font-bold text-sky-800">Source : {forecast?.source || "Open-Meteo / MET Norway"}</span></div>
    <div className="mt-5 flex flex-col gap-3 sm:flex-row"><input aria-label="Commune pour les prévisions" className={input+' sm:max-w-sm'} value={commune} onChange={e=>setCommune(e.target.value)} placeholder="Ex. Sédhiou"/><button onClick={loadForecast} disabled={saving} className="rounded-xl bg-sky-700 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">Consulter les prévisions</button>{user?<button onClick={subscribe} disabled={saving} className="rounded-xl border border-sky-200 px-5 py-3 text-sm font-bold text-sky-900 disabled:opacity-50">Activer les notifications</button>:<Link href="/login" className="rounded-xl border border-sky-200 px-5 py-3 text-center text-sm font-bold text-sky-900">Se connecter pour recevoir les alertes</Link>}</div>
    {forecast&&<><p className="mt-4 text-xs text-slate-500">Mis à jour le {new Date(forecast.retrievedAt).toLocaleString('fr-FR')} · {forecast.commune}</p><div className="mt-4 grid gap-3 sm:grid-cols-3">{forecast.days.map(day=><article key={day.date} className="rounded-xl border border-slate-200 bg-slate-50 p-4"><p className="text-sm font-bold text-slate-900">{new Date(day.date+'T12:00:00').toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'short'})}</p><p className="mt-2 text-lg font-extrabold text-sky-900">{day.condition}</p><p className="mt-1 text-sm text-slate-700">{day.temperatureMin ?? "—"}° – {day.temperatureMax ?? "—"}°C</p><p className="mt-1 text-xs text-slate-600">Pluie : {day.precipitationMm ?? "—"} mm{day.precipitationProbability == null ? " · probabilité non fournie" : " · probabilité " + day.precipitationProbability + "%"}</p><p className="text-xs text-slate-600">Vent max. : {day.windMaxKmh} km/h</p></article>)}</div>{forecast.alerts.length>0?<div className="mt-4 space-y-2">{forecast.alerts.map((a,i)=><div key={a.code+i} className="rounded-xl border border-amber-200 bg-amber-50 p-4"><p className="font-bold text-amber-950">{a.title} · {a.date} · vigilance {a.level}</p><p className="mt-1 text-sm text-amber-900">{a.message}</p></div>)}</div>:<p className="mt-4 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900">Aucun seuil de vigilance automatique détecté sur les trois jours.</p>}<p className="mt-3 text-xs leading-5 text-slate-500">{forecast.notice}</p></>}
    {user&&<div className="mt-5 border-t border-slate-100 pt-4"><h3 className="font-bold text-slate-900">Mes communes suivies</h3><div className="mt-2 flex flex-wrap gap-2">{subscriptions.map(s=><span key={s.commune} className="inline-flex items-center gap-2 rounded-full bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-900">{s.commune}<button onClick={()=>unsubscribe(s.commune)} aria-label={'Désactiver '+s.commune} className="font-black">×</button></span>)}{!subscriptions.length&&<p className="text-sm text-slate-500">Aucune commune suivie pour le moment.</p>}</div></div>}
   </section>
   {isVert&&<section className="mt-7 rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm sm:p-7">
    <div><p className="text-xs font-bold uppercase tracking-wider text-emerald-700">Gestion des missions</p><h2 className="mt-1 text-2xl font-extrabold text-slate-950">Tâches synchronisées</h2><p className="mt-2 text-sm text-slate-600">Chaque changement de statut est historisé et notifié au créateur et à l’agent concerné.</p></div>
    {canAssign&&<form onSubmit={createTask} className="mt-5 grid gap-3 rounded-xl bg-emerald-50 p-4 sm:grid-cols-2"><h3 className="font-bold text-emerald-950 sm:col-span-2">Créer et attribuer une mission</h3><input required className={input} placeholder="Titre de la mission" value={form.title} onChange={e=>setForm(f=>({...f,title:e.target.value}))}/><input required className={input} placeholder="Commune" value={form.commune} onChange={e=>setForm(f=>({...f,commune:e.target.value}))}/><input className={input} placeholder="Localité" value={form.locality} onChange={e=>setForm(f=>({...f,locality:e.target.value}))}/><select required className={input} value={form.assignedTo} onChange={e=>setForm(f=>({...f,assignedTo:e.target.value}))}><option value="">Choisir un agent Vert</option>{team.map(a=><option key={a.id} value={a.id}>{a.prenom} {a.nom} · {a.role}</option>)}</select><select className={input} value={form.priority} onChange={e=>setForm(f=>({...f,priority:e.target.value}))}>{Object.entries(PRIORITY_LABELS).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select><input type="datetime-local" className={input} value={form.dueAt} onChange={e=>setForm(f=>({...f,dueAt:e.target.value}))}/><textarea className={input+' sm:col-span-2'} rows="2" placeholder="Consignes et résultat attendu" value={form.description} onChange={e=>setForm(f=>({...f,description:e.target.value}))}/><button disabled={saving||!team.length} className="rounded-xl bg-emerald-800 px-5 py-3 text-sm font-bold text-white disabled:opacity-50 sm:col-span-2">Attribuer la mission</button></form>}
    <div className="mt-5 space-y-3">{tasks.map(task=><article key={task.id} className="rounded-xl border border-slate-200 p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase text-emerald-700">{task.commune}{task.locality?' · '+task.locality:''} · {PRIORITY_LABELS[task.priority]}</p><h3 className="mt-1 font-bold text-slate-950">{task.title}</h3><p className="mt-1 text-sm text-slate-600">{task.description||'Aucune consigne supplémentaire.'}</p><p className="mt-2 text-xs text-slate-500">Attribuée à {task.assignee_first_name} {task.assignee_last_name}{task.due_at?' · échéance '+new Date(task.due_at).toLocaleString('fr-FR'):''}</p></div><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">{STATUS_LABELS[task.status]||task.status}</span></div>
     {task.result_summary&&<p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700"><strong>Compte rendu :</strong> {task.result_summary}</p>}{(task.result_latitude!=null&&task.result_longitude!=null)&&<p className="mt-2 text-xs text-slate-500">Position de soumission : {Number(task.result_latitude).toFixed(5)}, {Number(task.result_longitude).toFixed(5)}</p>}{task.validation_comment&&<p className="mt-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900"><strong>Observation du validateur :</strong> {task.validation_comment}</p>}
     <div className="mt-3 flex flex-wrap gap-2">{task.assigned_to===user.id&&task.status==='a_faire'&&<button onClick={()=>updateTask(task,'en_cours')} className="rounded-lg border border-emerald-200 px-3 py-2 text-xs font-bold text-emerald-900">Démarrer</button>}{task.assigned_to===user.id&&['a_faire','en_cours','a_reprendre'].includes(task.status)&&<div className="mt-3 grid w-full gap-2 rounded-lg bg-emerald-50 p-3 sm:grid-cols-2"><label className="text-xs font-semibold text-emerald-950">Type de preuve<select className={input+' mt-1'} value={evidenceType[task.id]||'apres'} onChange={e=>setEvidenceType(v=>({...v,[task.id]:e.target.value}))}><option value="avant">Photo avant intervention</option><option value="apres">Photo après intervention</option><option value="autre">Autre document/photo</option></select></label><label className="text-xs font-semibold text-emerald-950">Ajouter une preuve (5 Mo max)<input type="file" accept="image/jpeg,image/png,image/webp" className="mt-2 block w-full text-xs" onChange={e=>uploadEvidence(task,e.target.files?.[0])}/></label><button type="button" onClick={()=>captureLocation(task.id)} className="rounded-lg border border-emerald-300 px-3 py-2 text-xs font-bold text-emerald-900">{gpsByTask[task.id]?'Position GPS capturée':'Capturer ma position GPS'}</button><p className="self-center text-xs text-slate-600">{gpsByTask[task.id]?'GPS prêt à être joint au compte rendu.':'La position est facultative et demande votre autorisation.'}</p></div>}{task.assigned_to===user.id&&['en_cours','a_reprendre'].includes(task.status)&&<><input className={input+' min-w-[200px] flex-1'} placeholder="Résultat / compte rendu" value={resultText[task.id]||''} onChange={e=>setResultText(v=>({...v,[task.id]:e.target.value}))}/><button onClick={()=>updateTask(task,'soumise')} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white">Soumettre le résultat</button></>}{canVerify&&task.status==='soumise'&&<><input className={input+' min-w-[220px] flex-1'} placeholder="Observation de validation (facultative)" value={validationNotes[task.id]||''} onChange={e=>setValidationNotes(v=>({...v,[task.id]:e.target.value}))}/><button onClick={()=>updateTask(task,'validee')} className="rounded-lg bg-sky-700 px-3 py-2 text-xs font-bold text-white">Valider le résultat</button></>}{canVerify&&task.status==='soumise'&&<button onClick={()=>updateTask(task,'a_reprendre')} className="rounded-lg border border-amber-300 px-3 py-2 text-xs font-bold text-amber-900">Demander une reprise</button>}</div><button type="button" onClick={()=>loadEvidence(task.id)} className="mt-3 rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700">{Object.prototype.hasOwnProperty.call(evidenceByTask,task.id)?'Actualiser les preuves':'Afficher les preuves de la mission'}</button>{(evidenceByTask[task.id]||[]).length>0&&<div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">{evidenceByTask[task.id].map(item=><button type="button" key={item.id} onClick={()=>previewEvidence(task,item)} className="overflow-hidden rounded-lg border border-slate-200 text-left">{evidencePreview[item.id]?<img src={evidencePreview[item.id]} alt="Preuve de mission" className="h-28 w-full object-cover"/>:<span className="flex h-28 items-center justify-center bg-slate-50 text-xs font-semibold text-emerald-800">Afficher la photo</span>}<span className="block px-2 py-1 text-xs font-semibold text-slate-700">{item.evidence_type==='avant'?'Avant':item.evidence_type==='apres'?'Après':'Autre'} · {new Date(item.created_at).toLocaleDateString('fr-FR')}</span>{item.latitude!=null&&item.longitude!=null&&<span className="block px-2 pb-2 text-[10px] text-slate-500">GPS : {Number(item.latitude).toFixed(4)}, {Number(item.longitude).toFixed(4)}</span>}</button>)}</div>}
    </article>)}{!tasks.length&&<p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">{loading?'Chargement des missions…':'Aucune mission attribuée ou créée pour le moment.'}</p>}</div>
    <button onClick={load} disabled={loading} className="mt-4 rounded-xl border border-emerald-200 px-4 py-2 text-sm font-bold text-emerald-900">{loading?'Actualisation…':'Actualiser les missions'}</button>
   </section>}
   <p className="mt-6 text-xs leading-5 text-slate-500">Les notifications climatiques sont envoyées automatiquement toutes les trois heures aux abonnés lorsqu’un seuil météo est détecté. Les bulletins officiels de l’ANACIM restent la référence pour les consignes de sécurité.</p>
  </div></main>
 </>
}
