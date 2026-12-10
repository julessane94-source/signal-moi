jest.mock('../config/database', () => ({ query: jest.fn() }));
jest.mock('../middleware/auth.middleware', () => ({ protect: (req, res, next) => next() }));

const db = require('../config/database');
const { router } = require('./health.routes');

const response = () => ({
  json: jest.fn(),
  status: jest.fn().mockReturnThis(),
});

const handler = (path, method, index = 0) => {
  const layer = router.stack.find(item => item.route?.path === path && item.route.methods[method]);
  if (!layer) throw new Error('Route not found: ' + method + ' ' + path);
  return layer.route.stack[index].handle;
};

describe('Signal-Moi Santé access and privacy controls', () => {
  beforeEach(() => db.query.mockReset());

  test('public directory only selects published facilities', async () => {
    db.query.mockResolvedValueOnce({ rows: [] });
    const res = response();
    await handler('/facilities', 'get')({ query: {} }, res);
    expect(db.query.mock.calls[0][0]).toContain('is_published=TRUE');
    expect(res.json).toHaveBeenCalledWith({ success: true, facilities: [] });
  });

  test('public campaign list only exposes published campaigns', async () => {
    db.query.mockResolvedValueOnce({ rows: [] });
    const res = response();
    await handler('/campaigns', 'get')({ query: {} }, res);
    expect(db.query.mock.calls[0][0]).toContain("status='publiee'");
    expect(res.json).toHaveBeenCalledWith({ success: true, campaigns: [] });
  });

  test('requires an explicit privacy attestation before accepting a community report', async () => {
    const res = response();
    await handler('/reports', 'post', 1)({
      user: { id: 'citizen-1', role: 'citoyen' },
      body: { title: 'Accès aux soins', description: 'Service fermé', category: 'acces_soins', commune: 'Bona' }
    }, res);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(db.query).not.toHaveBeenCalled();
  });

  test('rejects individual clinical details and contact information in report text', async () => {
    const res = response();
    await handler('/reports', 'post', 1)({
      user: { id: 'citizen-1', role: 'citoyen' },
      body: { title: 'Ordonnance de patient', description: 'Problème collectif', category: 'acces_soins', commune: 'Bona', privacyConfirmed: true }
    }, res);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(db.query).not.toHaveBeenCalled();
  });

  test('accepts a privacy-confirmed community report and records its history', async () => {
    db.query
      .mockResolvedValueOnce({ rows: [{ id: 'report-1', commune: 'Bona', status: 'nouveau' }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });
    const res = response();
    await handler('/reports', 'post', 1)({
      user: { id: 'citizen-1', role: 'citoyen' },
      body: { title: 'Point de service fermé', description: 'Le poste de santé est fermé depuis lundi.', category: 'rupture_service', commune: 'Bona', privacyConfirmed: true }
    }, res);
    expect(db.query).toHaveBeenCalledTimes(3);
    expect(db.query.mock.calls[1][0]).toContain('INSERT INTO signal_moi.health_report_events');
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
  });

  test('denies citizen access to the internal report register', async () => {
    const res = response();
    await handler('/reports', 'get', 1)({ user: { id: 'citizen-1', role: 'citoyen' }, query: {} }, res);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(db.query).not.toHaveBeenCalled();
  });

  test('limits local Health staff report listings to their assigned commune', async () => {
    db.query.mockResolvedValueOnce({ rows: [] });
    const res = response();
    await handler('/reports', 'get', 1)({ user: { id: 'relay-1', role: 'relais_sante', quartier: 'Bona' }, query: {} }, res);
    expect(db.query.mock.calls[0][0]).toContain('LOWER(commune)=LOWER($1)');
    expect(db.query.mock.calls[0][1]).toEqual(['Bona', 100]);
  });

  test('blocks a local Health manager from creating a campaign outside their commune', async () => {
    const res = response();
    await handler('/campaigns', 'post', 1)({
      user: { id: 'manager-1', role: 'responsable_sante', quartier: 'Bona' },
      body: { title: 'Sensibilisation', description: 'Information collective', campaignType: 'sensibilisation', commune: 'Goudomp' }
    }, res);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(db.query).not.toHaveBeenCalled();
  });
  test('allows a local Health manager to add a facility inside their assigned commune', async () => {
    db.query.mockResolvedValueOnce({ rows: [{ id: 'facility-1', commune: 'Bona', is_published: false }] });
    const res = response();
    await handler('/facilities', 'post', 1)({
      user: { id: 'manager-1', role: 'responsable_sante', quartier: 'Bona' },
      body: { name: 'Poste de santé de Bona', facilityType: 'poste_sante', commune: 'Bona', publish: false }
    }, res);
    expect(db.query).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO signal_moi.health_facilities'), expect.any(Array));
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
  });

  test('allows a national Health manager to publish a prevention campaign', async () => {
    db.query.mockResolvedValueOnce({ rows: [{ id: 'campaign-1', status: 'publiee' }] });
    const res = response();
    await handler('/campaigns', 'post', 1)({
      user: { id: 'national-1', role: 'sante', quartier: 'National' },
      body: { title: 'Prévention communautaire', description: 'Séance d’information collective.', campaignType: 'sensibilisation', commune: 'Bona', publish: true }
    }, res);
    expect(db.query).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO signal_moi.health_campaigns'), expect.any(Array));
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
  });

});
