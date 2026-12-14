const express = require('express');
const jwt = require('jsonwebtoken');
const db = require('../../config/database');

jest.mock('../../config/database', () => ({ query: jest.fn() }));

const router = require('../women.routes');
const secret = 'women-route-test-secret';
let server;
let base;

const token = (role = 'citoyen', id = 'user-1') =>
  jwt.sign({ id, role }, secret);

beforeAll(async () => {
  process.env.JWT_SECRET = secret;
  const app = express();
  app.use(express.json());
  app.use('/api/women', router);
  server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  base = 'http://127.0.0.1:' + server.address().port + '/api/women';
});

afterAll(async () => {
  await new Promise((resolve, reject) =>
    server.close(error => error ? reject(error) : resolve())
  );
});

beforeEach(() => db.query.mockReset());

async function request(path, { method = 'GET', bearer, body } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (bearer) headers.Authorization = 'Bearer ' + bearer;
  const response = await fetch(base + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  return { status: response.status, data: await response.json() };
}

describe('API Voix des femmes — sécurité et règles métier', () => {
  test('les consultations publiques sont accessibles sans connexion', async () => {
    db.query.mockResolvedValueOnce({ rows: [{ id: 'consult-1' }] });
    const result = await request('/consultations');
    expect(result.status).toBe(200);
    expect(result.data).toHaveLength(1);
  });

  test('le compteur public exclut les contributions privées et non validées', async () => {
    db.query.mockResolvedValueOnce({ rows: [] });
    await request('/consultations');
    expect(db.query.mock.calls[0][0]).toContain("p.status IN ('retenue','transmise')");
    expect(db.query.mock.calls[0][0]).toContain('p.is_public=true');
  });

  test('le détail public ne retourne que les contributions publiées et validées', async () => {
    db.query
      .mockResolvedValueOnce({ rows: [{ id: 'consult-1', status: 'ouverte' }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });
    const result = await request('/consultations/consult-1');
    expect(result.status).toBe(200);
    expect(db.query.mock.calls[1][0]).toContain("status IN ('retenue','transmise')");
    expect(db.query.mock.calls[1][0]).toContain('is_public=true');
  });

  test('une contribution exige une authentification', async () => {
    const result = await request('/consultations/consult-1/contributions', {
      method: 'POST',
      body: { title: 'Proposition', body: 'Texte suffisamment long' }
    });
    expect(result.status).toBe(401);
  });

  test('un citoyen ne peut pas créer une consultation', async () => {
    const result = await request('/consultations', {
      method: 'POST',
      bearer: token('citoyen'),
      body: { title: 'Titre', description: 'Description', theme: 'eau', commune: 'Sédhiou' }
    });
    expect(result.status).toBe(403);
  });

  test('un responsable autorisé peut créer une consultation valide', async () => {
    db.query.mockResolvedValueOnce({ rows: [{ id: 'consult-new', status: 'ouverte' }] });
    const result = await request('/consultations', {
      method: 'POST',
      bearer: token('admin'),
      body: { title: 'Consultation', description: 'Description complète', theme: 'eau', commune: 'Sédhiou' }
    });
    expect(result.status).toBe(201);
    expect(db.query.mock.calls[0][0]).toContain("VALUES($1,$2,$3,$4,$5,$6,$7,$8,'ouverte'");
  });

  test('une consultation clôturée refuse toute nouvelle contribution', async () => {
    db.query.mockResolvedValueOnce({ rows: [{ id: 'consult-1', status: 'cloturee', ends_at: null }] });
    const result = await request('/consultations/consult-1/contributions', {
      method: 'POST',
      bearer: token('citoyen'),
      body: { title: 'Proposition', body: 'Texte suffisamment long' }
    });
    expect(result.status).toBe(409);
    expect(db.query).toHaveBeenCalledTimes(1);
  });

  test('une contribution privée reste privée en base', async () => {
    db.query
      .mockResolvedValueOnce({ rows: [{ id: 'consult-1', status: 'ouverte', ends_at: null }] })
      .mockResolvedValueOnce({ rows: [{ id: 'contrib-1', is_public: false }] });
    const result = await request('/consultations/consult-1/contributions', {
      method: 'POST',
      bearer: token('citoyen', 'woman-42'),
      body: { title: 'Proposition', body: 'Texte suffisamment long', is_public: false, display_name: 'Ne pas afficher' }
    });
    expect(result.status).toBe(201);
    expect(db.query.mock.calls[1][0]).toContain('INSERT INTO signal_moi.women_contributions');
    expect(db.query.mock.calls[1][1][2]).toBe('woman-42');
    expect(db.query.mock.calls[1][1][5]).toBeNull();
    expect(db.query.mock.calls[1][1][8]).toBe(false);
  });

  test('seul le propriétaire consulte son historique', async () => {
    db.query.mockResolvedValueOnce({ rows: [] });
    const result = await request('/my/contributions', { bearer: token('citoyen', 'owner-7') });
    expect(result.status).toBe(200);
    expect(db.query.mock.calls[0][1]).toEqual(['owner-7']);
  });

  test('un citoyen ne peut pas modérer une contribution', async () => {
    const result = await request('/contributions/contrib-1/status', {
      method: 'PATCH',
      bearer: token('citoyen'),
      body: { status: 'retenue' }
    });
    expect(result.status).toBe(403);
  });

  test('un statut de modération inconnu est refusé', async () => {
    const result = await request('/contributions/contrib-1/status', {
      method: 'PATCH',
      bearer: token('admin'),
      body: { status: 'publier-tout' }
    });
    expect(result.status).toBe(400);
  });
  test('un citoyen ne peut pas consulter la file de modération', async () => {
    const result = await request('/moderation/queue', { bearer: token('citoyen') });
    expect(result.status).toBe(403);
    expect(db.query).not.toHaveBeenCalled();
  });

  test('la file de modération ne retourne que les contributions publiques hors protection', async () => {
    db.query.mockResolvedValueOnce({ rows: [{ id: 'public-1' }] });
    const result = await request('/moderation/queue', { bearer: token('admin') });
    expect(result.status).toBe(200);
    expect(result.data).toHaveLength(1);
    expect(db.query.mock.calls[0][0]).toContain('p.is_public=true');
    expect(db.query.mock.calls[0][0]).toContain("c.theme <> 'Sécurité et protection'");
  });

});
