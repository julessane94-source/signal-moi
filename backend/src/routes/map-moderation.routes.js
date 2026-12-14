const express=require('express');
const db=require('../config/database');
const {protect}=require('../middleware/auth.middleware');
const router=express.Router();
const TABLES={citizen:'signal_moi.signalements',vert:'signal_moi.environmental_reports',health_structure:'signal_moi.health_facilities',health_report:'signal_moi.health_reports'};
const admin=req=>['admin','administrateur'].includes(String(req.user?.role||'').trim().toLowerCase());
const reasonOf=req=>typeof req.body?.reason==='string'?req.body.reason.trim().slice(0,2000):'';
router.use(protect,(req,res,next)=>admin(req)?next():res.status(403).json({success:false,error:'Action réservée à l’administrateur.'}));

router.get('/items',async(req,res)=>{
 try{
  const queries=[
   `SELECT 'citizen' AS item_type,s.id,s.titre AS title,s.type AS category,s.localisation AS location,s.latitude,s.longitude,r.id IS NOT NULL AS removed,r.reason,r.removed_at
    FROM signal_moi.signalements s LEFT JOIN signal_moi.map_item_removals r ON r.item_type='citizen' AND r.item_id=s.id AND r.restored_at IS NULL
    WHERE (s.latitude IS NOT NULL AND s.longitude IS NOT NULL) OR r.id IS NOT NULL`,
   `SELECT 'vert' AS item_type,s.id,s.title,s.category,s.commune || COALESCE(' · '||s.locality,'') AS location,s.latitude,s.longitude,r.id IS NOT NULL AS removed,r.reason,r.removed_at
    FROM signal_moi.environmental_reports s LEFT JOIN signal_moi.map_item_removals r ON r.item_type='vert' AND r.item_id=s.id AND r.restored_at IS NULL
    WHERE (s.latitude IS NOT NULL AND s.longitude IS NOT NULL) OR r.id IS NOT NULL`,
   `SELECT 'health_structure' AS item_type,s.id,s.name AS title,s.facility_type AS category,s.commune || COALESCE(' · '||s.locality,'') AS location,s.latitude,s.longitude,r.id IS NOT NULL AS removed,r.reason,r.removed_at
    FROM signal_moi.health_facilities s LEFT JOIN signal_moi.map_item_removals r ON r.item_type='health_structure' AND r.item_id=s.id AND r.restored_at IS NULL
    WHERE (s.latitude IS NOT NULL AND s.longitude IS NOT NULL) OR r.id IS NOT NULL`,
   `SELECT 'health_report' AS item_type,s.id,s.title,s.category,s.commune || COALESCE(' · '||s.locality,'') AS location,s.latitude,s.longitude,r.id IS NOT NULL AS removed,r.reason,r.removed_at
    FROM signal_moi.health_reports s LEFT JOIN signal_moi.map_item_removals r ON r.item_type='health_report' AND r.item_id=s.id AND r.restored_at IS NULL
    WHERE (s.latitude IS NOT NULL AND s.longitude IS NOT NULL) OR r.id IS NOT NULL`
  ];
  const rows=await Promise.all(queries.map(sql=>db.query(sql)));
  return res.json({success:true,items:rows.flatMap(result=>result.rows)});
 }catch(e){console.error('[MAP ITEMS]',e.message);return res.status(500).json({success:false,error:'Éléments cartographiques indisponibles.'});}
});

router.post('/:type/:id/remove',async(req,res)=>{
 const table=TABLES[req.params.type],reason=reasonOf(req);
 if(!table)return res.status(400).json({success:false,error:'Type cartographique invalide.'});
 if(!reason)return res.status(400).json({success:false,error:'La justification du retrait est obligatoire.'});
 try{
  const result=await db.withTransaction(async({query})=>{
   const found=await query(`SELECT id,latitude,longitude FROM ${table} WHERE id=$1 FOR UPDATE`,[req.params.id]);
   const item=found.rows[0];if(!item)return {missing:true};
   const active=await query('SELECT id FROM signal_moi.map_item_removals WHERE item_type=$1 AND item_id=$2 AND restored_at IS NULL',[req.params.type,item.id]);
   if(active.rows.length)return {already:true};
   await query('INSERT INTO signal_moi.map_item_removals(item_type,item_id,latitude,longitude,reason,removed_by) VALUES($1,$2,$3,$4,$5,$6)',[req.params.type,item.id,item.latitude,item.longitude,reason,req.user.id]);
   await query(`UPDATE ${table} SET latitude=NULL,longitude=NULL WHERE id=$1`,[item.id]);
   return {ok:true};
  });
  if(result.missing)return res.status(404).json({success:false,error:'Dossier introuvable.'});
  if(result.already)return res.status(409).json({success:false,error:'Élément déjà retiré des cartes.'});
  return res.json({success:true,message:'Point retiré de toutes les cartes ; dossier conservé.'});
 }catch(e){console.error('[MAP REMOVE]',e.message);return res.status(500).json({success:false,error:'Retrait cartographique impossible.'});}
});
router.post('/:type/:id/restore',async(req,res)=>{
 const table=TABLES[req.params.type];if(!table)return res.status(400).json({success:false,error:'Type cartographique invalide.'});
 try{
  const result=await db.withTransaction(async({query})=>{
   const found=await query('SELECT id,latitude,longitude FROM signal_moi.map_item_removals WHERE item_type=$1 AND item_id=$2 AND restored_at IS NULL FOR UPDATE',[req.params.type,req.params.id]);
   const removal=found.rows[0];if(!removal)return {missing:true};
   const updated=await query(`UPDATE ${table} SET latitude=$1,longitude=$2 WHERE id=$3 RETURNING id`,[removal.latitude,removal.longitude,req.params.id]);
   if(!updated.rows.length)return {missing:true};
   await query('UPDATE signal_moi.map_item_removals SET restored_by=$1,restored_at=NOW() WHERE id=$2',[req.user.id,removal.id]);
   return {ok:true};
  });
  if(result.missing)return res.status(404).json({success:false,error:'Retrait actif ou dossier introuvable.'});
  return res.json({success:true,message:'Point rétabli sur toutes les cartes.'});
 }catch(e){console.error('[MAP RESTORE]',e.message);return res.status(500).json({success:false,error:'Rétablissement impossible.'});}
});
router.get('/history',async(req,res)=>{
 try{const q=await db.query(`SELECT r.id,r.item_type,r.item_id,r.reason,r.removed_at,r.restored_at,
 u1.prenom AS removed_by_first_name,u1.nom AS removed_by_last_name,u2.prenom AS restored_by_first_name,u2.nom AS restored_by_last_name
 FROM signal_moi.map_item_removals r LEFT JOIN signal_moi.users u1 ON u1.id=r.removed_by
 LEFT JOIN signal_moi.users u2 ON u2.id=r.restored_by ORDER BY r.removed_at DESC LIMIT 300`);
 return res.json({success:true,removals:q.rows});}
 catch(e){console.error('[MAP HISTORY]',e.message);return res.status(500).json({success:false,error:'Historique indisponible.'});}
});
module.exports=router;
