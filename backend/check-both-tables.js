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

console.log('Checking public.users...');
pool.query('SELECT id, email, role FROM public.users WHERE email = $1', ['collab@test.com'], (err, res) => {
    if(err) {
        console.error('Error:', err.message);
    } else {
        console.log('  Found:', res.rows.length, 'user(s)');
    }
    
    console.log('\nChecking signal_moi.users...');
    pool.query('SELECT id, email, role FROM signal_moi.users WHERE email = $1', ['collab@test.com'], (err2, res2) => {
        if(err2) {
            console.error('Error:', err2.message);
        } else {
            console.log('  Found:', res2.rows.length, 'user(s)');
        }
        pool.end();
    });
});
