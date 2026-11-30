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

pool.query('SELECT id, email, password FROM users WHERE email = $1', ['collab@test.com'], (err, res) => {
    if(err) {
        console.error('Error:', err.message);
    } else {
        if(res.rows.length > 0) {
            const user = res.rows[0];
            console.log('User ID:', user.id);
            console.log('Email:', user.email);
            console.log('Password hash present:', Boolean(user.password));
        } else {
            console.log('User not found');
        }
    }
    pool.end();
});
