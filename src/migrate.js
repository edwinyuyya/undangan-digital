// Menjalankan file SQL di netlify/database/migrations untuk hosting selain Netlify.
// (Di Netlify, migrasi dijalankan otomatis saat deploy.)   npm run migrate
const fs = require('fs');
const path = require('path');
const { getPool } = require('./db');

async function migrate() {
  const pool = getPool();
  await pool.query('CREATE TABLE IF NOT EXISTS app_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ DEFAULT now())');
  const here = typeof __dirname === 'string' ? path.join(__dirname, '..') : process.cwd();
  const dir = [path.join(here, 'netlify', 'database', 'migrations'), path.join(process.cwd(), 'netlify', 'database', 'migrations')]
    .find(d => fs.existsSync(d));
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort();
  for (const f of files) {
    const name = f.replace(/\.sql$/, '');
    const done = await pool.query('SELECT 1 FROM app_migrations WHERE name = $1', [name]);
    if (done.rowCount) continue;
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      await c.query(fs.readFileSync(path.join(dir, f), 'utf8'));
      await c.query('INSERT INTO app_migrations (name) VALUES ($1)', [name]);
      await c.query('COMMIT');
      console.log('migrasi diterapkan:', name);
    } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  }
}
module.exports = migrate;
if (require.main === module) migrate().then(() => getPool().end()).catch(e => { console.error(e); process.exit(1); });
