// Lapisan data: Postgres. Semua query lewat helper di sini.
// Koneksi: DATABASE_URL (hosting mana pun) atau Netlify Database (otomatis di Netlify).
// Query ditulis dengan placeholder "?" lalu diubah ke $1, $2, ... di sini.
const pg = require('pg');
const { AsyncLocalStorage } = require('async_hooks');

// COUNT/SUM di Postgres bertipe bigint/numeric -> jadikan angka JS.
pg.types.setTypeParser(20, v => parseInt(v, 10));
pg.types.setTypeParser(1700, v => parseFloat(v));

let pool;
function connectionString() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  try { return require('@netlify/database').getConnectionString(); } catch {}
  if (process.env.NETLIFY_DB_URL) return process.env.NETLIFY_DB_URL;
  throw new Error('Database belum diatur: set DATABASE_URL (lihat README).');
}
function getPool() {
  if (pool) return pool;
  const url = connectionString();
  const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
  pool = new pg.Pool({
    connectionString: url,
    max: Number(process.env.DB_POOL || 5),
    ssl: local || /sslmode=/.test(url) ? undefined : { rejectUnauthorized: false },
  });
  return pool;
}

const txStore = new AsyncLocalStorage();
function toPg(sql) {
  let i = 0, out = '', q = false;
  for (const c of sql) {
    if (c === "'") q = !q;
    out += c === '?' && !q ? '$' + ++i : c;
  }
  return out;
}
const query = (sql, params) => (txStore.getStore() || getPool()).query(toPg(sql), params);

const all = async (sql, ...p) => (await query(sql, p)).rows;
const get = async (sql, ...p) => (await query(sql, p)).rows[0];
// Untuk INSERT tambahkan "RETURNING id" agar lastInsertRowid terisi.
const run = async (sql, ...p) => {
  const r = await query(sql, p);
  return { changes: r.rowCount, lastInsertRowid: r.rows[0] ? r.rows[0].id : undefined };
};

async function tx(fn) {
  if (txStore.getStore()) return fn();
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const r = await txStore.run(client, fn);
    await client.query('COMMIT');
    return r;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally { client.release(); }
}

module.exports = { all, get, run, tx, getPool };
