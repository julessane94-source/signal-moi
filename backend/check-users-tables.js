const { Pool } = require('pg');

if (!process.env.DATABASE_URL) { console.error('DATABASE_URL est obligatoire.'); process.exit(1); }

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL est obligatoire. Configurez-la dans votre environnement.');
  process.exit(1);
}

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
});

pool.query(`
    SELECT table_schema, table_name 
    FROM information_schema.tables 
    WHERE table_name = 'users'
    ORDER BY table_schema
`, (err, res) => {
    if(err) {
        console.error('Error:', err.message);
    } else {
        console.log('Users tables found:');
        res.rows.forEach(row => {
            console.log(`  ${row.table_schema}.${row.table_name}`);
        });
    }
    pool.end();
});
