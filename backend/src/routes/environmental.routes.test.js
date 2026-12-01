const { validateReport, canManage } = require('../utils/environmental.validation');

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
