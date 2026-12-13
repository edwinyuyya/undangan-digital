-- Skema awal Undangan Digital (Postgres).
-- Waktu disimpan sebagai teks WIB "YYYY-MM-DD HH24:MI:SS" supaya mudah ditampilkan.
CREATE OR REPLACE FUNCTION now_wib() RETURNS text LANGUAGE sql STABLE AS
$$ SELECT to_char(now() AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI:SS') $$;

CREATE OR REPLACE FUNCTION wib_ago(i interval) RETURNS text LANGUAGE sql STABLE AS
$$ SELECT to_char((now() - i) AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI:SS') $$;

CREATE TABLE IF NOT EXISTS events (
  id          SERIAL PRIMARY KEY,
  slug        TEXT UNIQUE NOT NULL,
  type        TEXT NOT NULL DEFAULT 'wedding',
  title       TEXT NOT NULL,
  theme       TEXT NOT NULL DEFAULT 'elegan',
  staff_pin   TEXT NOT NULL,
  client_pin  TEXT NOT NULL,
  content     TEXT NOT NULL DEFAULT '{}',
  settings    TEXT NOT NULL DEFAULT '{}',
  created_at  TEXT NOT NULL DEFAULT now_wib()
);

CREATE TABLE IF NOT EXISTS seat_tables (
  id        SERIAL PRIMARY KEY,
  event_id  INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  name      TEXT NOT NULL,
  capacity  INTEGER NOT NULL DEFAULT 10,
  zone      TEXT NOT NULL DEFAULT '',
  UNIQUE (event_id, name)
);

CREATE TABLE IF NOT EXISTS guests (
  id           SERIAL PRIMARY KEY,
  event_id     INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  code         TEXT UNIQUE NOT NULL,
  name         TEXT NOT NULL,
  phone        TEXT NOT NULL DEFAULT '',
  category     TEXT NOT NULL DEFAULT 'reguler',
  side         TEXT NOT NULL DEFAULT 'bersama',
  pax_quota    INTEGER NOT NULL DEFAULT 2,
  session      TEXT NOT NULL DEFAULT '',
  table_id     INTEGER REFERENCES seat_tables(id) ON DELETE SET NULL,
  notes        TEXT NOT NULL DEFAULT '',
  rsvp_status  TEXT NOT NULL DEFAULT 'pending',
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
  created_at   TEXT NOT NULL DEFAULT now_wib()
);
CREATE INDEX IF NOT EXISTS idx_guests_event ON guests(event_id);

CREATE TABLE IF NOT EXISTS gifts (
  id           SERIAL PRIMARY KEY,
  event_id     INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  guest_id     INTEGER REFERENCES guests(id) ON DELETE SET NULL,
  method       TEXT NOT NULL,
  envelope_no  TEXT,
  amount       BIGINT,
  account      TEXT NOT NULL DEFAULT '',
  sender_name  TEXT NOT NULL DEFAULT '',
  note         TEXT NOT NULL DEFAULT '',
  status       TEXT NOT NULL DEFAULT 'diterima',
  created_at   TEXT NOT NULL DEFAULT now_wib(),
  UNIQUE (event_id, envelope_no)
);

CREATE TABLE IF NOT EXISTS wishes (
  id          SERIAL PRIMARY KEY,
  event_id    INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  guest_id    INTEGER REFERENCES guests(id) ON DELETE SET NULL,
  name        TEXT NOT NULL,
  message     TEXT NOT NULL,
  hidden      INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT now_wib()
);

CREATE TABLE IF NOT EXISTS activity (
  id          SERIAL PRIMARY KEY,
  event_id    INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  guest_id    INTEGER REFERENCES guests(id) ON DELETE SET NULL,
  action      TEXT NOT NULL,
  detail      TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL DEFAULT now_wib()
);
CREATE INDEX IF NOT EXISTS idx_activity_event ON activity(event_id, id);

-- Kunci rahasia untuk tanda tangan cookie (dibuat sekali, dipakai semua instance server).
CREATE TABLE IF NOT EXISTS app_secrets (
  name   TEXT PRIMARY KEY,
  value  TEXT NOT NULL
);
