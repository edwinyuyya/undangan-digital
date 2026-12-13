// Lapisan data: SQLite bawaan Node (node:sqlite), satu file database.
// Semua query lewat helper di sini supaya nanti mudah dipindah ke Postgres/Supabase.
const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const fs = require('fs');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'undangan.db');
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS events (
  id          INTEGER PRIMARY KEY,
  slug        TEXT UNIQUE NOT NULL,             -- dipakai di link: /i/<slug>/<kode>
  type        TEXT NOT NULL DEFAULT 'wedding',  -- wedding | birthday | other
  title       TEXT NOT NULL,
  theme       TEXT NOT NULL DEFAULT 'elegan',   -- nama file di public/themes/<theme>.css
  staff_pin   TEXT NOT NULL,                    -- PIN petugas scanner di lokasi
  client_pin  TEXT NOT NULL,                    -- PIN klien (pemilik acara) untuk dashboard
  content     TEXT NOT NULL DEFAULT '{}',       -- isi undangan (JSON)
  settings    TEXT NOT NULL DEFAULT '{}',       -- pengaturan (JSON)
  created_at  TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS seat_tables (
  id        INTEGER PRIMARY KEY,
  event_id  INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  name      TEXT NOT NULL,
  capacity  INTEGER NOT NULL DEFAULT 10,
  zone      TEXT NOT NULL DEFAULT '',           -- mis. "VIP", "Keluarga", "Umum"
  UNIQUE(event_id, name)
);

CREATE TABLE IF NOT EXISTS guests (
  id           INTEGER PRIMARY KEY,
  event_id     INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  code         TEXT UNIQUE NOT NULL,            -- kode unik di link & QR
  name         TEXT NOT NULL,
  phone        TEXT NOT NULL DEFAULT '',
  category     TEXT NOT NULL DEFAULT 'reguler', -- reguler | vip | vvip | keluarga
  side         TEXT NOT NULL DEFAULT 'bersama', -- pria | wanita | bersama
  pax_quota    INTEGER NOT NULL DEFAULT 2,      -- jumlah orang yang boleh dibawa
  session      TEXT NOT NULL DEFAULT '',        -- sesi kedatangan, mis. "Resepsi 1"
  table_id     INTEGER REFERENCES seat_tables(id) ON DELETE SET NULL,
  notes        TEXT NOT NULL DEFAULT '',
  rsvp_status  TEXT NOT NULL DEFAULT 'pending', -- pending | hadir | tidak | ragu
  rsvp_pax     INTEGER NOT NULL DEFAULT 0,
  dietary      TEXT NOT NULL DEFAULT '',
  rsvp_at      TEXT,
  opened_at    TEXT,
  open_count   INTEGER NOT NULL DEFAULT 0,
  sent_at      TEXT,
  checkin_at   TEXT,
  checkin_pax  INTEGER NOT NULL DEFAULT 0,
  souvenir_at  TEXT,
  souvenir_qty INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_guests_event ON guests(event_id);

CREATE TABLE IF NOT EXISTS gifts (
  id           INTEGER PRIMARY KEY,
  event_id     INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  guest_id     INTEGER REFERENCES guests(id) ON DELETE SET NULL,
  method       TEXT NOT NULL,                   -- amplop | transfer | ewallet | kado
  envelope_no  TEXT,                            -- nomor stiker amplop, mis. AMP-0007
  amount       INTEGER,                         -- rupiah, boleh kosong (belum dihitung)
  account      TEXT NOT NULL DEFAULT '',        -- rekening tujuan (untuk transfer)
  sender_name  TEXT NOT NULL DEFAULT '',
  note         TEXT NOT NULL DEFAULT '',
  status       TEXT NOT NULL DEFAULT 'diterima',-- klaim (dari tamu, belum dicek) | diterima
  created_at   TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  UNIQUE(event_id, envelope_no)
);

CREATE TABLE IF NOT EXISTS wishes (
  id          INTEGER PRIMARY KEY,
  event_id    INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  guest_id    INTEGER REFERENCES guests(id) ON DELETE SET NULL,
  name        TEXT NOT NULL,
  message     TEXT NOT NULL,
  hidden      INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS activity (
  id          INTEGER PRIMARY KEY,
  event_id    INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  guest_id    INTEGER REFERENCES guests(id) ON DELETE SET NULL,
  action      TEXT NOT NULL,                    -- checkin | souvenir | envelope | walkin | rsvp | open
  detail      TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_activity_event ON activity(event_id, id);
`);

const all = (sql, ...p) => db.prepare(sql).all(...p);
const get = (sql, ...p) => db.prepare(sql).get(...p);
const run = (sql, ...p) => db.prepare(sql).run(...p);

function tx(fn) {
  db.exec('BEGIN');
  try { const r = fn(); db.exec('COMMIT'); return r; }
  catch (e) { db.exec('ROLLBACK'); throw e; }
}

module.exports = { db, all, get, run, tx, DB_PATH };
