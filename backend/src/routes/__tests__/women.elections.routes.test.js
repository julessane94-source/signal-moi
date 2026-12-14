const express = require('express');
const jwt = require('jsonwebtoken');
const db = require('../../config/database');
jest.mock('../../config/database', () => ({ query: jest.fn() }));
const router = require('../women.elections.routes');
const secret = 'women-election-test-secret';
let server, base;
const token = (id='user-1') => jwt.sign({ id }, secret);
beforeAll(async () => {
  process.env.JWT_SECRET = secret;
  const app = express(); app.use(express.json()); app.use('/api/women/elections', router);
  server = app.listen(0); await new Promise(resolve => server.once('listening', resolve));
  base = 'http://127.0.0.1:' + server.address().port + '/api/women/elections';
});
afterAll(async () => new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve())));
beforeEach(() => db.query.mockReset());
async function request(path,{method='GET',bearer,body}={}) {
  const headers={}; if(body!==undefined) headers['Content-Type']='application/json';
  if(bearer) headers.Authorization='Bearer '+bearer;
  const response=await fetch(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
  return {status:response.status,data:await response.json()};
}
describe('Veille électorale des femmes',()=>{
  test('refuse un citoyen pour la consultation des dossiers',async()=>{
    db.query.mockResolvedValueOnce({rows:[{id:'user-1',role:'citoyen',is_active:true}]});
    const r=await request('/reports',{bearer:token()}); expect(r.status).toBe(403);
  });
  test('un administrateur peut consulter les dossiers et l’accès est journalisé',async()=>{
    db.query.mockResolvedValueOnce({rows:[{id:'user-1',role:'admin',is_active:true}]})
      .mockResolvedValueOnce({rows:[]}).mockResolvedValueOnce({rows:[]});
    const r=await request('/reports',{bearer:token()}); expect(r.status).toBe(200);
    expect(db.query.mock.calls[2][0]).toContain('women_election_report_audit');
  });
  test('chiffre le récit avant stockage',async()=>{
    db.query.mockResolvedValueOnce({rows:[]});
    const r=await request('/reports',{method:'POST',body:{category:'intimidation',commune:'Sédhiou',details:'Une personne a tenté de menacer des électrices devant le lieu de réunion.'}});
    expect(r.status).toBe(201); const stored=db.query.mock.calls[0][1][6];
    expect(stored).not.toContain('menacer'); expect(stored.split('.')).toHaveLength(3);
  });
  test('refuse une catégorie inconnue',async()=>{
    const r=await request('/reports',{method:'POST',body:{category:'fraude-magique',commune:'Sédhiou',details:'Description suffisamment longue pour le test.'}});
    expect(r.status).toBe(400);
  });
});
