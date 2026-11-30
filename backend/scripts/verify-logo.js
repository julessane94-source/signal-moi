const { Client } = require('pg');

if (!process.env.DATABASE_URL) { console.error('DATABASE_URL est obligatoire.'); process.exit(1); }

const url = process.env.DATABASE_URL;

const client = new Client({ connectionString: url, ssl: { rejectUnauthorized: false } });

(async () => {
  try {
    await client.connect();
    const res = await client.query('select cle, valeur from site_config where cle = $1', ['logoUrl']);
    console.log('LOGO_RESULT=' + JSON.stringify(res.rows));
  } catch (err) {
    console.error('QUERY_ERR', err);
    process.exit(1);
  } finally {
    await client.end();
  }
})();
