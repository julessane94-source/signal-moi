const { Pool } = require('pg');

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL est obligatoire.');
  process.exit(1);
}

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL est obligatoire. Configurez-la dans votre environnement.');
  process.exit(1);
}

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
});

pool.query('SELECT id, email, role FROM users WHERE email = $1', ['collab@test.com'], (err, res) => {
    if(err) {
        console.error('Error:', err.message);
    } else {
        console.log('Result:', JSON.stringify(res.rows, null, 2));
    }
    pool.end();
});
