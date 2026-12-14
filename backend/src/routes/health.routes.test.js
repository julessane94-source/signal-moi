jest.mock('../config/database', () => ({ query: jest.fn() }));
jest.mock('../middleware/auth.middleware', () => ({ protect: (req, res, next) => next() }));

const db = require('../config/database');
const router = require('./health.routes');

const response = () => ({ json: jest.fn(), status: jest.fn().mockReturnThis() });
const postReport = () => {
  const layer = router.stack.find(item => item.route?.path === '/reports' && item.route.methods.post);
  if (!layer) throw new Error('POST /reports route not found');
  return layer.route.stack[layer.route.stack.length - 1].handle;
};

describe('Signal-Moi Santé privacy controls', () => {
  beforeEach(() => db.query.mockReset());

  test('requires explicit privacy confirmation', async () => {
    const res = response();
    await postReport()({ user: { id: 'citizen-1', role: 'citoyen' }, body: {
      title: 'Accès aux soins', description: 'Service fermé', category: 'acces_soins', commune: 'Bona'
    } }, res);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(db.query).not.toHaveBeenCalled();
  });


  test('uses the assigned commune for local health-team scope', async () => {
    const layer = router.stack.find(item => item.route?.path === '/observatory' && item.route.methods.get);
    const handler = layer.route.stack[layer.route.stack.length - 1].handle;
    db.query.mockResolvedValue({ rows: [{}] });
    const res = response();
    await handler({ user: { id: 'staff-1', role: 'responsable_sante', commune: 'Sédhiou', quartier: 'Ancienne valeur' } }, res);
    expect(db.query).toHaveBeenCalledTimes(5);
    for (const call of db.query.mock.calls) expect(call[1]).toEqual(['Sédhiou']);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ scope: 'commune' }));
  });

  test('rejects a local health-team account without an assigned commune', async () => {
    const layer = router.stack.find(item => item.route?.path === '/observatory' && item.route.methods.get);
    const handler = layer.route.stack[layer.route.stack.length - 1].handle;
    const res = response();
    await handler({ user: { id: 'staff-2', role: 'agent_sante' } }, res);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(db.query).not.toHaveBeenCalled();
  });

  test.each([
    ['diagnostic', 'Diagnostic : maladie chronique'],
    ['email', 'Contact : personne@example.com'],
    ['telephone', 'Appelez le 77 123 45 67'],
    ['patient', 'Patient : nom renseigné'],
    ['resultat accentué', 'Le patient attend son résultat d’examen.'],
    ['resultat non accentué', "Le patient attend son resultat d'examen."],
    ['dossier médical', 'Merci de consulter le dossier médical individuel.'],
  ])('rejects individual health or contact data (%s)', async (_kind, description) => {
    const res = response();
    await postReport()({ user: { id: 'citizen-1', role: 'citoyen' }, body: {
      title: 'Problème collectif', description, category: 'acces_soins', commune: 'Bona', privacyConfirmed: true
    } }, res);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(db.query).not.toHaveBeenCalled();
  });
});
