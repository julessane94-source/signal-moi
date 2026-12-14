const express=require('express');
const jwt=require('jsonwebtoken');
const db=require('../../config/database');
jest.mock('../../config/database',()=>({query:jest.fn()}));
const router=require('../women.directory.routes');
const secret='women-directory-test-secret';
let server,base;
const token=(role='citoyen',id='user-1')=>jwt.sign({id,role},secret);
beforeAll(async()=>{process.env.JWT_SECRET=secret;const app=express();app.use(express.json());app.use('/api/women',router);server=app.listen(0);await new Promise(r=>server.once('listening',r));base='http://127.0.0.1:'+server.address().port+'/api/women';});
afterAll(async()=>new Promise((resolve,reject)=>server.close(e=>e?reject(e):resolve())));
beforeEach(()=>db.query.mockReset());
async function request(path,{method='GET',bearer,body}={}){const headers={};if(body!==undefined)headers['Content-Type']='application/json';if(bearer)headers.Authorization='Bearer '+bearer;const r=await fetch(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,data:await r.json()};}
describe('Réseau des femmes et canal confidentiel',()=>{
 test('le répertoire ne retourne que les instances publiées et actives',async()=>{db.query.mockResolvedValueOnce({rows:[]});const r=await request('/instances');expect(r.status).toBe(200);expect(db.query.mock.calls[0][0]).toContain('is_public=true AND is_active=true');});
 test('les représentantes privées ne sont jamais exposées',async()=>{db.query.mockResolvedValueOnce({rows:[]});await request('/representatives');expect(db.query.mock.calls[0][0]).toContain('is_public=true');expect(db.query.mock.calls[0][0]).toContain("status='active'");});
 test('un citoyen ne peut pas créer une instance',async()=>{db.query.mockResolvedValueOnce({rows:[{id:'u1',role:'citoyen',is_active:true}]});const r=await request('/instances',{method:'POST',bearer:token(),body:{name:'Structure',instance_type:'association',commune:'Sédhiou'}});expect(r.status).toBe(403);});
 test('un rôle expiré ou désactivé est rejeté avant gestion',async()=>{db.query.mockResolvedValueOnce({rows:[{id:'u1',role:'admin',is_active:false}]});const r=await request('/instances',{method:'POST',bearer:token('admin'),body:{name:'Structure',instance_type:'association',commune:'Sédhiou'}});expect(r.status).toBe(401);});
 test('un signalement valide est stocké chiffré et renvoie une référence',async()=>{db.query.mockResolvedValueOnce({rows:[]});const r=await request('/violence-reports',{method:'POST',body:{category:'violence_psychologique',narrative:'Je souhaite être accompagnée dans cette situation.'}});expect(r.status).toBe(201);expect(r.data.reference_code).toMatch(/^VF-/);const params=db.query.mock.calls[0][1];expect(params[7]).not.toContain('Je souhaite');expect(params[7].split('.')).toHaveLength(3);});
 test('un citoyen ne peut pas consulter les dossiers confidentiels',async()=>{db.query.mockResolvedValueOnce({rows:[{id:'u1',role:'citoyen',is_active:true}]});const r=await request('/violence-reports',{bearer:token()});expect(r.status).toBe(403);});
});
