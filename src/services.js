// Logika bisnis yang dipakai bersama oleh rute admin, publik, dan petugas.
const { all, get, run } = require('./db');
const U = require('./util');

const eventById = id => U.parseEvent(get('SELECT * FROM events WHERE id = ?', Number(id)));
const eventBySlug = slug => U.parseEvent(get('SELECT * FROM events WHERE slug = ?', String(slug)));

function uniqueGuestCode() {
  for (;;) {
    const c = U.randomCode(6);
    if (!get('SELECT 1 FROM guests WHERE code = ?', c)) return c;
  }
}

const GUEST_FIELDS = ['name', 'phone', 'category', 'side', 'pax_quota', 'session', 'table_id', 'notes'];

function cleanGuest(input, partial = false) {
  const g = {};
  for (const k of GUEST_FIELDS) {
    if (!(k in input) && partial) continue;
    let v = input[k];
    if (k === 'name') v = String(v || '').trim().slice(0, 120);
    else if (k === 'phone') v = U.normalizePhone(v);
    else if (k === 'category') v = U.CATEGORIES.includes(v) ? v : 'reguler';
    else if (k === 'side') v = U.SIDES.includes(v) ? v : 'bersama';
    else if (k === 'pax_quota') v = Math.max(1, Math.min(50, parseInt(v, 10) || 1));
    else if (k === 'table_id') v = v ? Number(v) : null;
    else v = String(v ?? '').trim().slice(0, 500);
    g[k] = v;
  }
  if (!partial && !g.name) throw httpError(400, 'Nama tamu wajib diisi');
  return g;
}

function createGuest(eventId, input) {
  const g = cleanGuest(input);
  if (!input.pax_quota) g.pax_quota = 2;
  const code = uniqueGuestCode();
  const r = run(
    `INSERT INTO guests (event_id, code, name, phone, category, side, pax_quota, session, table_id, notes)
     VALUES (?,?,?,?,?,?,?,?,?,?)`,
    eventId, code, g.name, g.phone, g.category, g.side, g.pax_quota, g.session, g.table_id, g.notes);
  return guestById(r.lastInsertRowid);
}

const GUEST_SELECT = `
  SELECT g.*, t.name AS table_name, t.zone AS table_zone
  FROM guests g LEFT JOIN seat_tables t ON t.id = g.table_id`;
const guestById = id => get(`${GUEST_SELECT} WHERE g.id = ?`, Number(id));
const guestByCode = (eventId, code) =>
  get(`${GUEST_SELECT} WHERE g.event_id = ? AND g.code = ?`, eventId, String(code || '').toUpperCase().trim());

// Data tamu yang boleh dilihat dari halaman undangan.
function guestPublic(g, event) {
  if (!g) return null;
  return {
    code: g.code, name: g.name, category: g.category, side: g.side,
    pax_quota: g.pax_quota, session: g.session,
    table: event.settings.show_table ? (g.table_name || '') : '',
    rsvp_status: g.rsvp_status, rsvp_pax: g.rsvp_pax, dietary: g.dietary,
    checked_in: !!g.checkin_at,
  };
}

function logActivity(eventId, guestId, action, detail = '') {
  run('INSERT INTO activity (event_id, guest_id, action, detail) VALUES (?,?,?,?)',
    eventId, guestId || null, action, String(detail));
}

function stats(eventId) {
  const s = get(`
    SELECT COUNT(*) AS guests,
      COALESCE(SUM(pax_quota),0) AS quota,
      COALESCE(SUM(rsvp_status='hadir'),0) AS rsvp_yes,
      COALESCE(SUM(rsvp_status='tidak'),0) AS rsvp_no,
      COALESCE(SUM(rsvp_status='ragu'),0) AS rsvp_maybe,
      COALESCE(SUM(rsvp_status='pending'),0) AS rsvp_pending,
      COALESCE(SUM(CASE WHEN rsvp_status='hadir' THEN rsvp_pax ELSE 0 END),0) AS pax_expected,
      COALESCE(SUM(sent_at IS NOT NULL),0) AS sent,
      COALESCE(SUM(opened_at IS NOT NULL),0) AS opened,
      COALESCE(SUM(checkin_at IS NOT NULL),0) AS checked_in,
      COALESCE(SUM(checkin_pax),0) AS pax_arrived,
      COALESCE(SUM(souvenir_at IS NOT NULL),0) AS souvenir_given,
      COALESCE(SUM(souvenir_qty),0) AS souvenir_qty
    FROM guests WHERE event_id = ?`, eventId);
  const group = col => all(`
    SELECT ${col} AS key, COUNT(*) AS guests, SUM(pax_quota) AS quota,
      SUM(rsvp_status='hadir') AS rsvp_yes,
      SUM(CASE WHEN rsvp_status='hadir' THEN rsvp_pax ELSE 0 END) AS pax_expected,
      SUM(checkin_at IS NOT NULL) AS checked_in, SUM(checkin_pax) AS pax_arrived
    FROM guests WHERE event_id = ? GROUP BY ${col} ORDER BY guests DESC`, eventId);
  const gifts = all(`
    SELECT gf.method, COALESCE(g.side,'tanpa tamu') AS side, gf.status,
      COUNT(*) AS count, COALESCE(SUM(gf.amount),0) AS amount,
      SUM(gf.method='amplop' AND gf.amount IS NULL) AS uncounted
    FROM gifts gf LEFT JOIN guests g ON g.id = gf.guest_id
    WHERE gf.event_id = ? GROUP BY gf.method, side, gf.status`, eventId);
  const tables = all(`
    SELECT t.id, t.name, t.capacity, t.zone,
      COUNT(g.id) AS guests,
      COALESCE(SUM(CASE WHEN g.rsvp_status='hadir' THEN g.rsvp_pax
                        WHEN g.rsvp_status='tidak' THEN 0 ELSE g.pax_quota END),0) AS seats_needed,
      COALESCE(SUM(g.checkin_pax),0) AS arrived
    FROM seat_tables t LEFT JOIN guests g ON g.table_id = t.id
    WHERE t.event_id = ? GROUP BY t.id ORDER BY t.name`, eventId);
  const wishes = get('SELECT COUNT(*) AS n FROM wishes WHERE event_id = ?', eventId).n;
  return { ...s, by_category: group('category'), by_side: group('side'), by_session: group('session'), gifts, tables, wishes };
}

// Isi QR bisa berupa URL pass (https://.../p/ABC123), kode tamu saja, atau stiker amplop (AMP-0007).
function parseScan(text) {
  const t = String(text || '').trim();
  const env = t.match(/AMP-?(\d{1,5})/i);
  if (env) return { type: 'envelope', value: 'AMP-' + env[1].padStart(4, '0') };
  const url = t.match(/\/p\/([A-Z0-9]{4,10})/i);
  if (url) return { type: 'guest', value: url[1].toUpperCase() };
  const urlInvite = t.match(/\/i\/[^/]+\/([A-Z0-9]{4,10})/i);
  if (urlInvite) return { type: 'guest', value: urlInvite[1].toUpperCase() };
  if (/^[A-Z0-9]{4,10}$/i.test(t)) return { type: 'guest', value: t.toUpperCase() };
  return { type: 'unknown', value: t };
}

function httpError(status, message) {
  const e = new Error(message); e.status = status; return e;
}

module.exports = {
  eventById, eventBySlug, createGuest, cleanGuest, guestById, guestByCode, guestPublic,
  logActivity, stats, parseScan, httpError, GUEST_SELECT, uniqueGuestCode,
};
