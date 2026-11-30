const { Client } = require('pg');

if (!process.env.DATABASE_URL) { console.error('DATABASE_URL est obligatoire.'); process.exit(1); }

const url = process.env.DATABASE_URL;
const value = '/uploads/IMG-20221117-WA0001.jpg';

const client = new Client({ connectionString: url, ssl: { rejectUnauthorized: false } });

(async () => {
  try {
    await client.connect();
    await client.query(
      'INSERT INTO site_config(cle, valeur) VALUES ($1, $2) ON CONFLICT (cle) DO UPDATE SET valeur = EXCLUDED.valeur',
      ['logoUrl', value]
    );
    await client.query(
      'INSERT INTO site_config(cle, valeur) VALUES ($1, $2) ON CONFLICT (cle) DO UPDATE SET valeur = EXCLUDED.valeur',
      ['logo_url', value]
    );
    console.log('UPDATED_OK', value);
  } catch (err) {
    console.error('UPDATE_ERR', err);
    process.exit(1);
  } finally {
    await client.end();
  }
})();
