const { validateReport, canManage, getAccessScope, hasCapability, canAccessCommune } = require('../utils/environmental.validation');

describe('Signal-Moi Vert report validation', () => {
  const valid = {
    title: 'Décharge sauvage',
    description: 'Déchets déposés près du cours d’eau.',
    category: 'dechets',
    commune: 'Commune pilote',
    latitude: 12.55,
    longitude: -16.27,
    clientRequestId: '8a6c5a91-2e64-4db7-8c35-3f4c9b0f6a12'
  };
  test('accepts a valid environmental report', () => {
    expect(validateReport(valid).value.category).toBe('dechets');
  });
  test('rejects categories outside the environmental register', () => {
    expect(validateReport({ ...valid, category: 'urgence_police' }).error).toBeTruthy();
  });
  test('rejects incomplete or out-of-range GPS coordinates', () => {
    expect(validateReport({ ...valid, longitude: null }).error).toBeTruthy();
    expect(validateReport({ ...valid, latitude: 120 }).error).toBeTruthy();
  });
  test('requires a UUID idempotency key when supplied', () => {
    expect(validateReport({ ...valid, clientRequestId: 'not-a-uuid' }).error).toBeTruthy();
  });
  test('does not grant environmental management access to Police accounts', () => {
    expect(canManage({ role: 'relais_vert' })).toBe(true);
    expect(canManage({ role: 'commissariat' })).toBe(false);
    expect(canManage({ role: 'citoyen' })).toBe(false);
  });
});

 

jest.mock('../config/database', () => ({ query: jest.fn() }));
jest.mock('../middleware/auth.middleware', () => ({ protect: (req, res, next) => next() }));

describe('Signal-Moi Vert routes module', () => {
  test('loads the router and exposes the environmental categories and statuses', () => {
    const routes = require('./environmental.routes');
    expect(routes.router).toBeDefined();
    expect(routes.CATEGORIES.has('dechets')).toBe(true);
    expect(routes.STATUSES.has('nouveau')).toBe(true);
  });

  test('notifies active admins and scoped Vert accounts when a new alert is created', async () => {
    const db = require('../config/database');
    db.query.mockReset();
    db.query
      .mockResolvedValueOnce({ rows: [{ id: 'alert-1', title: 'Décharge sauvage', commune: 'Bona', created: true }] })
      .mockResolvedValueOnce({ rows: [] });
    const { router } = require('./environmental.routes');
    const layer = router.stack.find((item) => item.route?.path === '/reports' && item.route.methods.post);
    const handler = layer.route.stack[1].handle;
    const res = { json: jest.fn(), status: jest.fn().mockReturnThis() };

    await handler({ user: { id: 'citizen-1', role: 'citoyen' }, body: {
      title: 'Décharge sauvage', description: 'Déchets près du cours d’eau.',
      category: 'dechets', commune: 'Bona',
      clientRequestId: '8a6c5a91-2e64-4db7-8c35-3f4c9b0f6a12'
    } }, res);

    expect(db.query).toHaveBeenCalledTimes(2);
    expect(db.query.mock.calls[1][0]).toContain('INSERT INTO signal_moi.notifications');
    expect(db.query.mock.calls[1][0]).toContain("'admin','administrateur','environnement','environnementaliste','coordinateur_vert','relais_vert'");
    expect(db.query.mock.calls[1][1]).toEqual([
      'Nouvelle alerte « Décharge sauvage » enregistrée à Bona.', 'alert-1', 'Bona'
    ]);
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true, created: true }));
  });

  test('lists reports without missing validation helpers', async () => {
    const db = require('../config/database');
    const { router } = require('./environmental.routes');
    db.query.mockResolvedValueOnce({ rows: [] });
    const layer = router.stack.find((item) => item.route?.path === '/reports' && item.route.methods.get);
    const handler = layer.route.stack[1].handle;
    const res = { json: jest.fn(), status: jest.fn().mockReturnThis() };

    await handler({ user: { id: 'citizen-1', role: 'citoyen' }, query: {} }, res);

    expect(db.query).toHaveBeenCalled();
    expect(res.json).toHaveBeenCalledWith({ success: true, reports: [] });
  });
  test('protects aggregated environmental indicators from citizen accounts', async () => {
    const db = require('../config/database');
    db.query.mockClear();
    const { router } = require('./environmental.routes');
    const layer = router.stack.find((item) => item.route?.path === '/reports/summary' && item.route.methods.get);
    const handler = layer.route.stack[1].handle;
    const res = { json: jest.fn(), status: jest.fn().mockReturnThis() };

    await handler({ user: { id: 'citizen-1', role: 'citoyen' } }, res);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(db.query).not.toHaveBeenCalled();
  });

  test('returns aggregated totals and breakdowns for authorized coordinators', async () => {
    const db = require('../config/database');
    const { router } = require('./environmental.routes');
    const layer = router.stack.find((item) => item.route?.path === '/reports/summary' && item.route.methods.get);
    const handler = layer.route.stack[1].handle;
    const rows = [
      [{ total: 4, active: 3, resolved: 1, geolocated: 2 }],
      [{ status: 'nouveau', count: 2 }],
      [{ category: 'dechets', count: 4 }],
      [{ commune: 'Sédhiou', count: 4, active: 3 }],
      [{ month: '2026-12', count: 4 }],
    ];
    rows.forEach((value) => db.query.mockResolvedValueOnce({ rows: value }));
    const res = { json: jest.fn(), status: jest.fn().mockReturnThis() };

    await handler({ user: { id: 'manager-1', role: 'coordinateur_vert', quartier: 'Sédhiou' } }, res);

    expect(db.query).toHaveBeenCalledTimes(5);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      success: true,
      totals: rows[0][0],
      communes: rows[3],
    }));
  });

});

describe('Signal-Moi Vert role capabilities and territorial scope', () => {
  test('uses the assigned commune as a mandatory scope for field roles', () => {
    expect(getAccessScope({ role: 'relais_vert', quartier: 'Bona' })).toEqual({ global: false, commune: 'Bona' });
    expect(getAccessScope({ role: 'relais_vert', quartier: 'Non renseigne' })).toEqual({ global: false, commune: null });
    expect(getAccessScope({ role: 'environnement' })).toEqual({ global: true, commune: null });
  });

  test('does not allow a field account to access another commune', () => {
    const relay = { role: 'relais_vert', quartier: 'Bona' };
    expect(canAccessCommune(relay, 'Bona')).toBe(true);
    expect(canAccessCommune(relay, 'Goudomp')).toBe(false);
    expect(canAccessCommune({ role: 'environnement' }, 'Goudomp')).toBe(true);
  });

  test('separates alert coordination from ecological validation', () => {
    expect(hasCapability({ role: 'coordinateur_vert' }, 'alerts:manage')).toBe(true);
    expect(hasCapability({ role: 'coordinateur_vert' }, 'ecology:verify')).toBe(false);
    expect(hasCapability({ role: 'environnementaliste' }, 'ecology:verify')).toBe(true);
    expect(hasCapability({ role: 'relais_vert' }, 'field:submit')).toBe(true);
    expect(hasCapability({ role: 'relais_vert' }, 'ecology:write')).toBe(false);
  });
});

describe('Territorial restrictions on environmental routes', () => {
  test('blocks a scoped manager without an assigned commune', async () => {
    const db = require('../config/database');
    db.query.mockClear();
    const { router } = require('./environmental.routes');
    const layer = router.stack.find((item) => item.route?.path === '/reports/summary' && item.route.methods.get);
    const handler = layer.route.stack[1].handle;
    const res = { json: jest.fn(), status: jest.fn().mockReturnThis() };

    await handler({ user: { id: 'relay-1', role: 'relais_vert', quartier: 'Non renseigne' } }, res);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(db.query).not.toHaveBeenCalled();
  });

  test('forces a scoped alert listing to the assigned commune', async () => {
    const db = require('../config/database');
    db.query.mockClear();
    db.query.mockResolvedValueOnce({ rows: [] });
    const { router } = require('./environmental.routes');
    const layer = router.stack.find((item) => item.route?.path === '/reports' && item.route.methods.get);
    const handler = layer.route.stack[1].handle;
    const res = { json: jest.fn(), status: jest.fn().mockReturnThis() };

    await handler({ user: { id: 'relay-1', role: 'relais_vert', quartier: 'Bona' }, query: {} }, res);

    expect(db.query).toHaveBeenCalledWith(
      expect.stringContaining('LOWER(commune) = LOWER($1)'),
      ['Bona', 50]
    );
    expect(res.json).toHaveBeenCalledWith({ success: true, reports: [] });
  });
});
