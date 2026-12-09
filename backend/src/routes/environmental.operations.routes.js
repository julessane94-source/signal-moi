const express = require('express');
const db = require('../config/database');
const { protect } = require('../middleware/auth.middleware');
const { cleanText, getAccessScope, hasCapability, canAccessCommune } = require('../utils/environmental.validation');

const router = express.Router();
const ROLE = (req) => String(req.user?.role || '').trim().toLowerCase();
const GLOBAL = new Set(['admin', 'administrateur', 'environnement']);
const COORDINATORS = new Set(['admin', 'administrateur', 'environnement', 'coordinateur_vert']);
const EXPERTS = new Set(['admin', 'administrateur', 'environnement', 'environnementaliste']);
const TASK_STATUSES = new Set(['a_faire','en_cours','soumise','validee','a_reprendre','annulee']);
const priorityValues = new Set(['basse','normale','haute','urgente']);
const ensureScope = (req, res) => {
  const scope = getAccessScope(req.user);
  if (!scope.global && !scope.commune) {
    res.status(403).json({ success:false, error:'Aucune commune/zone n’est affectée à ce compte.' });
    return null;
  }
  return scope;
};
const notify = async (userId, title, message, referenceId, link='/vert/operations') => {
  await db.query(
    `INSERT INTO signal_moi.notifications (id,user_id,type,titre,message,lien,reference_id,est_lu,created_at)
     VALUES (gen_random_uuid(),$1,'environnement', $2,$3,$4,$5,false,NOW())`,
    [userId,title,message,link,referenceId]
  );
};

router.get('/tasks', protect, async (req,res) => {
  if (!hasCapability(req.user, 'field:submit')) return res.status(403).json({success:false,error:'Accès réservé aux équipes Signal-Moi Vert.'});
  const scope=ensureScope(req,res); if(!scope) return;
  try {
    const values=[]; const where=[];
    if(!scope.global){values.push(scope.commune);where.push(`LOWER(t.commune)=LOWER($${values.length})`);}
    if(ROLE(req)==='relais_vert'){values.push(req.user.id);where.push(`t.assigned_to=$${values.length}`);}
    if(req.query.status && TASK_STATUSES.has(req.query.status)){values.push(req.query.status);where.push(`t.status=$${values.length}`);}
    values.push(Math.min(Math.max(Number.parseInt(req.query.limit,10)||100,1),200));
    const result=await db.query(
      `SELECT t.id,t.title,t.description,t.commune,t.locality,t.priority,t.status,t.assigned_to,t.created_by,t.due_at,t.result_summary,t.submitted_at,t.validated_at,t.result_latitude,t.result_longitude,t.validation_comment,t.created_at,t.updated_at,
       a.prenom AS assignee_first_name,a.nom AS assignee_last_name,a.role AS assignee_role,
       c.prenom AS creator_first_name,c.nom AS creator_last_name
       FROM signal_moi.environmental_tasks t
       JOIN signal_moi.users a ON a.id=t.assigned_to
       JOIN signal_moi.users c ON c.id=t.created_by
       ${where.length?'WHERE '+where.join(' AND '):''}
       ORDER BY CASE t.priority WHEN 'urgente' THEN 1 WHEN 'haute' THEN 2 WHEN 'normale' THEN 3 ELSE 4 END,t.due_at NULLS LAST,t.created_at DESC
       LIMIT $${values.length}`,values);
    res.json({success:true,tasks:result.rows});
  } catch(error){console.error('[VERT TASK LIST]',error.message);res.status(500).json({success:false,error:'Chargement des missions indisponible.'});}
});

router.post('/tasks', protect, async(req,res)=>{
  if(!COORDINATORS.has(ROLE(req))) return res.status(403).json({success:false,error:'Seuls les coordinateurs et responsables habilités peuvent créer et attribuer une mission.'});
  const scope=ensureScope(req,res);if(!scope)return;
  const b=req.body||{};
  const title=cleanText(b.title,180),description=cleanText(b.description,3000),commune=cleanText(b.commune,120),locality=cleanText(b.locality,180);
  const assignee=cleanText(b.assignedTo,80),priority=cleanText(b.priority,16)||'normale';
  if(!title||!commune||!assignee||!priorityValues.has(priority)) return res.status(400).json({success:false,error:'Titre, commune, agent et priorité valide sont obligatoires.'});
  if(!scope.global&&!canAccessCommune(req.user,commune)) return res.status(403).json({success:false,error:'Cette commune est hors de votre périmètre.'});
  try{
    const agent=await db.query(`SELECT id,prenom,nom,role,quartier FROM signal_moi.users WHERE id=$1 AND is_active IS DISTINCT FROM false AND LOWER(role) IN ('relais_vert','coordinateur_vert','environnementaliste','environnement')`,[assignee]);
    if(!agent.rows[0]) return res.status(400).json({success:false,error:'Le destinataire doit être un compte Vert actif.'});
    if(!GLOBAL.has(ROLE(req))&&!canAccessCommune(agent.rows[0],commune)) return res.status(403).json({success:false,error:'Le destinataire n’est pas affecté à cette commune.'});
    const dueAt=b.dueAt?new Date(b.dueAt):null;
    if(dueAt&&!Number.isFinite(dueAt.getTime())) return res.status(400).json({success:false,error:'Date limite invalide.'});
    const result=await db.query(`INSERT INTO signal_moi.environmental_tasks(title,description,commune,locality,priority,assigned_to,created_by,due_at)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,[title,description||null,commune,locality||null,priority,assignee,req.user.id,dueAt]);
    const task=result.rows[0];
    await db.query(`INSERT INTO signal_moi.environmental_task_events(task_id,actor_id,new_status,comment) VALUES($1,$2,'a_faire','Mission créée et attribuée')`,[task.id,req.user.id]);
    await notify(assignee,'Nouvelle mission Signal-Moi Vert',`Une mission « ${title} » vous a été attribuée à ${commune}.`,task.id);
    res.status(201).json({success:true,task});
  }catch(error){console.error('[VERT TASK CREATE]',error.message);res.status(500).json({success:false,error:'Création de la mission impossible.'});}
});

router.patch('/tasks/:id/status',protect,async(req,res)=>{
  const next=cleanText(req.body?.status,24),comment=cleanText(req.body?.comment,3000);
  const resultSummary=cleanText(req.body?.resultSummary,5000);
  const validationComment=cleanText(req.body?.validationComment,3000);
  const latitude=req.body?.latitude==null||req.body.latitude===''?null:Number(req.body.latitude);
  const longitude=req.body?.longitude==null||req.body.longitude===''?null:Number(req.body.longitude);
  if ((latitude===null)!==(longitude===null) || (latitude!==null&&(!Number.isFinite(latitude)||latitude < -90||latitude > 90||!Number.isFinite(longitude)||longitude < -180||longitude > 180))) return res.status(400).json({success:false,error:'Coordonnées GPS invalides.'});
  if(!TASK_STATUSES.has(next))return res.status(400).json({success:false,error:'Statut de mission invalide.'});
  try{
    const current=await db.query('SELECT * FROM signal_moi.environmental_tasks WHERE id=$1',[req.params.id]);
    const task=current.rows[0];if(!task)return res.status(404).json({success:false,error:'Mission introuvable.'});
    if(!canAccessCommune(req.user,task.commune))return res.status(404).json({success:false,error:'Mission introuvable.'});
    const isAssignee=String(task.assigned_to)===String(req.user.id);
    const isCoordinator=COORDINATORS.has(ROLE(req));
    const isExpert=EXPERTS.has(ROLE(req));
    if(!isAssignee&&!isCoordinator&&!isExpert)return res.status(403).json({success:false,error:'Vous ne pouvez pas modifier cette mission.'});
    if(next==='validee'&&!isExpert)return res.status(403).json({success:false,error:'Seul un environnementaliste ou responsable habilité peut valider le résultat.'});
    if(next==='soumise'&&(!isAssignee&&!isCoordinator))return res.status(403).json({success:false,error:'Seul l’agent chargé de la mission peut soumettre son résultat.'});
    if(next==='soumise'&&!resultSummary)return res.status(400).json({success:false,error:'Décrivez le résultat avant de soumettre la mission.'});
    if(next==='validee'&&task.status!=='soumise')return res.status(409).json({success:false,error:'Seule une mission soumise peut être validée.'});
    if(next==='a_reprendre'&&!validationComment)return res.status(400).json({success:false,error:'Expliquez les corrections attendues avant de renvoyer la mission.'});
    if(next==='a_reprendre'&&task.status!=='soumise')return res.status(409).json({success:false,error:'Seule une mission soumise peut être renvoyée pour reprise.'});
    const updated=await db.query(`UPDATE signal_moi.environmental_tasks SET status=$2,result_summary=CASE WHEN $3<>'' THEN $3 ELSE result_summary END,
      submitted_at=CASE WHEN $2='soumise' THEN NOW() ELSE submitted_at END,
      result_latitude=CASE WHEN $2='soumise' THEN $4 ELSE result_latitude END,
      result_longitude=CASE WHEN $2='soumise' THEN $5 ELSE result_longitude END,
      validated_by=CASE WHEN $2='validee' THEN $6 ELSE validated_by END,
      validated_at=CASE WHEN $2='validee' THEN NOW() ELSE validated_at END,
      validation_comment=CASE WHEN $2='soumise' THEN NULL WHEN $2 IN ('validee','a_reprendre') AND $7<>'' THEN $7 ELSE validation_comment END,updated_at=NOW()
      WHERE id=$1 RETURNING *`,[task.id,next,resultSummary,latitude,longitude,req.user.id,validationComment]);
    await db.query(`INSERT INTO signal_moi.environmental_task_events(task_id,actor_id,previous_status,new_status,comment)
      VALUES($1,$2,$3,$4,$5)`,[task.id,req.user.id,task.status,next,comment||validationComment||resultSummary||null]);
    const recipients=new Set([String(task.created_by),String(task.assigned_to)]);
    for(const userId of recipients) if(userId!==String(req.user.id)) await notify(userId,'Mise à jour d’une mission Vert',`La mission « ${task.title} » est maintenant : ${next.replace('_',' ')}.`,task.id);
    res.json({success:true,task:updated.rows[0]});
  }catch(error){console.error('[VERT TASK UPDATE]',error.message);res.status(500).json({success:false,error:'Mise à jour de la mission impossible.'});}
});

router.get('/tasks/:id/events',protect,async(req,res)=>{
  if (!hasCapability(req.user, 'field:submit')) return res.status(403).json({success:false,error:'Accès réservé aux équipes Signal-Moi Vert.'});
  try{
    const task=await db.query('SELECT id,commune,assigned_to,created_by FROM signal_moi.environmental_tasks WHERE id=$1',[req.params.id]);
    const item=task.rows[0];if(!item||!canAccessCommune(req.user,item.commune))return res.status(404).json({success:false,error:'Mission introuvable.'});
    if(ROLE(req)==='relais_vert'&&String(item.assigned_to)!==String(req.user.id))return res.status(403).json({success:false,error:'Accès non autorisé.'});
    const events=await db.query(`SELECT e.id,e.previous_status,e.new_status,e.comment,e.created_at,u.prenom,u.nom
      FROM signal_moi.environmental_task_events e JOIN signal_moi.users u ON u.id=e.actor_id
      WHERE e.task_id=$1 ORDER BY e.created_at ASC`,[req.params.id]);
    res.json({success:true,events:events.rows});
  }catch(error){console.error('[VERT TASK EVENTS]',error.message);res.status(500).json({success:false,error:'Historique indisponible.'});}
});

router.get('/team/assignable',protect,async(req,res)=>{
  if(!COORDINATORS.has(ROLE(req)))return res.status(403).json({success:false,error:'Accès réservé aux coordinateurs.'});
  const scope=ensureScope(req,res);if(!scope)return;
  try{
    const result=await db.query(`SELECT id,prenom,nom,role,quartier FROM signal_moi.users
      WHERE is_active IS DISTINCT FROM false AND LOWER(role) IN ('relais_vert','coordinateur_vert','environnementaliste','environnement')
      AND ($1::text IS NULL OR LOWER(quartier)=LOWER($1)) ORDER BY prenom,nom`,[scope.commune]);
    res.json({success:true,team:result.rows});
  }catch(error){console.error('[VERT ASSIGNABLE TEAM]',error.message);res.status(500).json({success:false,error:'Liste des agents indisponible.'});}
});


const { forecast } = require('../services/environmental-climate.service');

// Prévisions locales utilisables par les citoyens et les équipes Vert connectés.
router.get('/climate/forecast', async(req,res)=>{
  const commune=cleanText(req.query.commune,120);
  if(!commune)return res.status(400).json({success:false,error:'Précisez une commune.'});
  try{const data=await forecast(commune);res.json({success:true,forecast:data});}
  catch(error){console.error('[VERT CLIMATE FORECAST]',error.message);res.status(503).json({success:false,error:error.message||'Prévisions indisponibles.'});}
});
router.get('/climate/subscriptions',protect,async(req,res)=>{
  try{const result=await db.query('SELECT commune,enabled,updated_at FROM signal_moi.environmental_climate_subscriptions WHERE user_id=$1 ORDER BY commune',[req.user.id]);res.json({success:true,subscriptions:result.rows});}
  catch(error){console.error('[VERT CLIMATE SUBSCRIPTIONS]',error.message);res.status(500).json({success:false,error:'Consultation des abonnements impossible.'});}
});
router.post('/climate/subscriptions',protect,async(req,res)=>{
  const commune=cleanText(req.body?.commune,120);
  if(!commune)return res.status(400).json({success:false,error:'Commune obligatoire.'});
  try{
    const result=await db.query(`INSERT INTO signal_moi.environmental_climate_subscriptions(user_id,commune,enabled)
      VALUES($1,$2,true) ON CONFLICT(user_id,commune) DO UPDATE SET enabled=true,updated_at=NOW()
      RETURNING commune,enabled,updated_at`,[req.user.id,commune]);
    res.status(201).json({success:true,subscription:result.rows[0],message:'Vous recevrez les alertes climatiques détectées pour cette commune.'});
  }catch(error){console.error('[VERT CLIMATE SUBSCRIBE]',error.message);res.status(500).json({success:false,error:'Activation des alertes impossible.'});}
});
router.delete('/climate/subscriptions/:commune',protect,async(req,res)=>{
  const commune=cleanText(req.params.commune,120);
  try{await db.query('DELETE FROM signal_moi.environmental_climate_subscriptions WHERE user_id=$1 AND LOWER(commune)=LOWER($2)',[req.user.id,commune]);res.json({success:true});}
  catch(error){console.error('[VERT CLIMATE UNSUBSCRIBE]',error.message);res.status(500).json({success:false,error:'Désactivation impossible.'});}
});
router.get('/climate/alerts',protect,async(req,res)=>{
  try{const result=await db.query(`SELECT a.id,a.commune,a.alert_code,a.level,a.title,a.message,a.forecast_date,a.source,a.created_at
    FROM signal_moi.environmental_climate_alerts a
    JOIN signal_moi.environmental_climate_subscriptions s ON LOWER(s.commune)=LOWER(a.commune)
    WHERE s.user_id=$1 AND s.enabled=true AND a.forecast_date>=CURRENT_DATE
    ORDER BY a.forecast_date,a.created_at DESC LIMIT 50`,[req.user.id]);res.json({success:true,alerts:result.rows});}
  catch(error){console.error('[VERT CLIMATE ALERTS]',error.message);res.status(500).json({success:false,error:'Historique des alertes indisponible.'});}
});


const IMAGE_MIME_EXTENSIONS = { 'image/jpeg':['.jpg','.jpeg'], 'image/png':['.png'], 'image/webp':['.webp'] };
router.post('/tasks/:id/evidence',protect,async(req,res)=>{
  if(!hasCapability(req.user,'field:submit'))return res.status(403).json({success:false,error:'Accès réservé aux équipes Signal-Moi Vert.'});
  const evidenceType=cleanText(req.body?.evidenceType,16);
  const fileName=cleanText(req.body?.fileName,255);
  const dataUrl=String(req.body?.dataUrl||'');
  const latitude=req.body?.latitude==null||req.body.latitude===''?null:Number(req.body.latitude);
  const longitude=req.body?.longitude==null||req.body.longitude===''?null:Number(req.body.longitude);
  if(!['avant','apres','autre'].includes(evidenceType))return res.status(400).json({success:false,error:'Type de preuve invalide.'});
  if((latitude===null)!==(longitude===null)||(latitude!==null&&(!Number.isFinite(latitude)||latitude < -90||latitude > 90||!Number.isFinite(longitude)||longitude < -180||longitude > 180)))return res.status(400).json({success:false,error:'Coordonnées GPS invalides.'});
  const match=dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if(!match)return res.status(400).json({success:false,error:'Fichier invalide. Formats acceptés : JPG, PNG, WebP.'});
  const buffer=Buffer.from(match[2],'base64');
  if(!buffer.length||buffer.length>5*1024*1024)return res.status(413).json({success:false,error:'La preuve doit faire au maximum 5 Mo.'});
  const validSignature=(match[1]==='image/jpeg'&&buffer.length>3&&buffer[0]===0xff&&buffer[1]===0xd8&&buffer[2]===0xff)||(match[1]==='image/png'&&buffer.length>=8&&buffer.subarray(0,8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a])))||(match[1]==='image/webp'&&buffer.length>=12&&buffer.toString('ascii',0,4)==='RIFF'&&buffer.toString('ascii',8,12)==='WEBP');
  if(!validSignature)return res.status(400).json({success:false,error:'Le contenu du fichier ne correspond pas à une image valide.'});
  const extension=require('path').extname(fileName).toLowerCase();
  if(!IMAGE_MIME_EXTENSIONS[match[1]]?.includes(extension))return res.status(400).json({success:false,error:'Le nom du fichier ne correspond pas à son format.'});
  try{
    const found=await db.query('SELECT id,commune,assigned_to,status FROM signal_moi.environmental_tasks WHERE id=$1',[req.params.id]);
    const task=found.rows[0];if(!task||!canAccessCommune(req.user,task.commune))return res.status(404).json({success:false,error:'Mission introuvable.'});
    const allowed=String(task.assigned_to)===String(req.user.id)||COORDINATORS.has(ROLE(req))||EXPERTS.has(ROLE(req));
    if(!allowed)return res.status(403).json({success:false,error:'Vous ne pouvez pas joindre une preuve à cette mission.'});
    if(!['a_faire','en_cours','a_reprendre','soumise'].includes(task.status))return res.status(409).json({success:false,error:'Cette mission ne reçoit plus de preuves.'});
    const saved=await db.query(`INSERT INTO signal_moi.environmental_task_evidence
      (task_id,uploaded_by,evidence_type,file_name,mime_type,file_size,file_data,latitude,longitude)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)
      RETURNING id,evidence_type,file_name,mime_type,file_size,latitude,longitude,created_at`,
      [task.id,req.user.id,evidenceType,fileName,match[1],buffer.length,buffer,latitude,longitude]);
    res.status(201).json({success:true,evidence:saved.rows[0]});
  }catch(error){console.error('[VERT TASK EVIDENCE CREATE]',error.message);res.status(500).json({success:false,error:'Enregistrement de la preuve impossible.'});}
});
router.get('/tasks/:id/evidence',protect,async(req,res)=>{
  if(!hasCapability(req.user,'field:submit'))return res.status(403).json({success:false,error:'Accès réservé aux équipes Signal-Moi Vert.'});
  try{
    const found=await db.query('SELECT id,commune,assigned_to FROM signal_moi.environmental_tasks WHERE id=$1',[req.params.id]);
    const task=found.rows[0];if(!task||!canAccessCommune(req.user,task.commune))return res.status(404).json({success:false,error:'Mission introuvable.'});
    if(ROLE(req)==='relais_vert'&&String(task.assigned_to)!==String(req.user.id))return res.status(403).json({success:false,error:'Accès non autorisé.'});
    const rows=await db.query(`SELECT id,evidence_type,file_name,mime_type,file_size,latitude,longitude,created_at
      FROM signal_moi.environmental_task_evidence
      WHERE task_id=$1 ORDER BY created_at ASC LIMIT 30`,[task.id]);
    res.json({success:true,evidence:rows.rows});
  }catch(error){console.error('[VERT TASK EVIDENCE LIST]',error.message);res.status(500).json({success:false,error:'Chargement des preuves impossible.'});}
});


router.get('/tasks/:id/evidence/:evidenceId',protect,async(req,res)=>{
  if(!hasCapability(req.user,'field:submit'))return res.status(403).json({success:false,error:'Accès réservé aux équipes Signal-Moi Vert.'});
  try{
    const found=await db.query('SELECT id,commune,assigned_to FROM signal_moi.environmental_tasks WHERE id=$1',[req.params.id]);
    const task=found.rows[0];if(!task||!canAccessCommune(req.user,task.commune))return res.status(404).json({success:false,error:'Mission introuvable.'});
    if(ROLE(req)==='relais_vert'&&String(task.assigned_to)!==String(req.user.id))return res.status(403).json({success:false,error:'Accès non autorisé.'});
    const file=await db.query('SELECT mime_type,file_data FROM signal_moi.environmental_task_evidence WHERE id=$1 AND task_id=$2',[req.params.evidenceId,task.id]);
    if(!file.rows[0])return res.status(404).json({success:false,error:'Preuve introuvable.'});
    res.setHeader('Cache-Control','private, no-store');res.type(file.rows[0].mime_type).send(file.rows[0].file_data);
  }catch(error){console.error('[VERT TASK EVIDENCE FILE]',error.message);res.status(500).json({success:false,error:'Lecture de la preuve impossible.'});}
});

module.exports=router;
