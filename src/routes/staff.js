// API petugas di lokasi: scan QR untuk check-in, amplop, dan souvenir; layar sambutan.
const express = require('express');
const { all, get, run, tx } = require('../db');
const S = require('../services');
const A = require('../auth');

const r = express.Router();
const wrap = fn => (req, res, next) => { try { const out = fn(req, res); if (out !== undefined) res.json(out); } catch (e) { next(e); } };

r.post('/staff/:slug/login', wrap(req => {
  A.login({ ...req, body: { ...req.body, mode: 'staff', slug: req.params.slug }, ip: req.ip, secure: req.secure }, req.res);
  return { ok: true };
}));

r.get('/staff/:slug/info', A.requireStaff, wrap(req => {
  const e = req.event;
  return { title: e.title, slug: e.slug, type: e.type, names: e.content.display_names || e.title,
    souvenir_requires_checkin: e.settings.souvenir_requires_checkin };
}));

function staffGuest(g) {
  if (!g) return null;
  const envs = all("SELECT envelope_no, amount FROM gifts WHERE guest_id = ? AND method = 'amplop'", g.id);
  return {
    id: g.id, code: g.code, name: g.name, category: g.category, side: g.side, pax_quota: g.pax_quota,
    session: g.session, table: g.table_name || '', table_zone: g.table_zone || '', notes: g.notes,
    rsvp_status: g.rsvp_status, rsvp_pax: g.rsvp_pax, dietary: g.dietary,
    checkin_at: g.checkin_at, checkin_pax: g.checkin_pax, souvenir_at: g.souvenir_at, souvenir_qty: g.souvenir_qty,
    envelopes: envs,
  };
}

function envelopeInfo(eventId, no) {
  const env = get(`SELECT gf.*, g.code AS guest_code FROM gifts gf LEFT JOIN guests g ON g.id = gf.guest_id
                   WHERE gf.event_id = ? AND gf.envelope_no = ?`, eventId, no);
  return {
    envelope_no: no, registered: !!env, amount: env ? env.amount : null, note: env ? env.note : '',
    guest: env && env.guest_code ? staffGuest(S.guestByCode(eventId, env.guest_code)) : null,
  };
}

// Satu pintu untuk hasil scan: tamu atau stiker amplop.
r.get('/staff/:slug/scan', A.requireStaff, wrap(req => {
  const p = S.parseScan(req.query.text);
  if (p.type === 'envelope') return { type: 'envelope', envelope: envelopeInfo(req.event.id, p.value) };
  if (p.type === 'guest') {
    const g = S.guestByCode(req.event.id, p.value);
    if (!g) {
      const other = get('SELECT 1 FROM guests WHERE code = ?', p.value);
      throw S.httpError(404, other ? 'QR ini milik undangan acara lain' : 'Kode tamu tidak ditemukan');
    }
    return { type: 'guest', guest: staffGuest(g) };
  }
  throw S.httpError(400, 'QR tidak dikenali');
}));

r.get('/staff/:slug/search', A.requireStaff, wrap(req => {
  const q = String(req.query.q || '').trim();
  if (q.length < 2) return [];
  return all(`${S.GUEST_SELECT} WHERE g.event_id = ? AND (g.name LIKE ? OR g.code = ? OR g.phone LIKE ?)
              ORDER BY g.name COLLATE NOCASE LIMIT 20`, req.event.id, `%${q}%`, q.toUpperCase(), `%${q}%`).map(staffGuest);
}));

function guestFor(req) {
  const g = S.guestByCode(req.event.id, req.body.code);
  if (!g) throw S.httpError(404, 'Tamu tidak ditemukan');
  return g;
}

r.post('/staff/:slug/checkin', A.requireStaff, wrap(req => {
  const g = guestFor(req);
  if (g.checkin_at) return { already: true, guest: staffGuest(g) };
  const pax = Math.max(1, Math.min(50, parseInt(req.body.pax, 10) || g.rsvp_pax || 1));
  run("UPDATE guests SET checkin_at = datetime('now','localtime'), checkin_pax = ? WHERE id = ?", pax, g.id);
  S.logActivity(req.event.id, g.id, 'checkin', `${pax} org`);
  return { ok: true, over_quota: pax > g.pax_quota, guest: staffGuest(S.guestById(g.id)) };
}));

// Tamu tanpa undangan/QR (walk-in): dicatat langsung dan check-in.
r.post('/staff/:slug/walkin', A.requireStaff, wrap(req => {
  const name = String(req.body.name || '').trim();
  if (!name) throw S.httpError(400, 'Isi nama tamu');
  const pax = Math.max(1, parseInt(req.body.pax, 10) || 1);
  const g = S.createGuest(req.event.id, { name, pax_quota: pax, category: req.body.category, side: req.body.side, notes: 'Walk-in' });
  run("UPDATE guests SET checkin_at = datetime('now','localtime'), checkin_pax = ?, rsvp_status = 'hadir', rsvp_pax = ? WHERE id = ?", pax, pax, g.id);
  S.logActivity(req.event.id, g.id, 'checkin', `walk-in ${pax} org`);
  return { ok: true, guest: staffGuest(S.guestById(g.id)) };
}));

r.post('/staff/:slug/souvenir', A.requireStaff, wrap(req => {
  const g = guestFor(req);
  if (g.souvenir_at) return { already: true, guest: staffGuest(g) };
  if (req.event.settings.souvenir_requires_checkin && !g.checkin_at)
    throw S.httpError(400, 'Tamu belum check-in. Arahkan ke meja penerima tamu dulu.');
  const qty = Math.max(1, Math.min(20, parseInt(req.body.qty, 10) || 1));
  run("UPDATE guests SET souvenir_at = datetime('now','localtime'), souvenir_qty = ? WHERE id = ?", qty, g.id);
  S.logActivity(req.event.id, g.id, 'souvenir', `${qty} pcs`);
  return { ok: true, guest: staffGuest(S.guestById(g.id)) };
}));

// Daftarkan / perbarui amplop: tautkan nomor stiker ke tamu, dan/atau isi nominal saat dihitung.
r.post('/staff/:slug/envelope', A.requireStaff, wrap(req => {
  const p = S.parseScan(req.body.envelope_no);
  if (p.type !== 'envelope') throw S.httpError(400, 'Nomor amplop tidak valid (contoh: AMP-0007)');
  const no = p.value;
  const g = req.body.code ? S.guestByCode(req.event.id, req.body.code) : null;
  if (req.body.code && !g) throw S.httpError(404, 'Tamu tidak ditemukan');
  const amount = req.body.amount !== undefined && req.body.amount !== ''
    ? parseInt(String(req.body.amount).replace(/\D/g, ''), 10) : undefined;
  tx(() => {
    const existing = get('SELECT * FROM gifts WHERE event_id = ? AND envelope_no = ?', req.event.id, no);
    if (!existing) {
      run(`INSERT INTO gifts (event_id, guest_id, method, envelope_no, amount, sender_name, note, status)
           VALUES (?,?, 'amplop', ?,?,?,?, 'diterima')`, req.event.id, g ? g.id : null, no,
        amount ?? null, g ? g.name : '', String(req.body.note || ''));
    } else {
      if (g && existing.guest_id && existing.guest_id !== g.id && !req.body.force)
        throw S.httpError(409, `Amplop ${no} sudah tercatat atas nama tamu lain`);
      run(`UPDATE gifts SET guest_id = COALESCE(?, guest_id), sender_name = CASE WHEN ? != '' THEN ? ELSE sender_name END,
           amount = COALESCE(?, amount), note = COALESCE(?, note) WHERE id = ?`,
        g ? g.id : null, g ? g.name : '', g ? g.name : '', amount ?? null, req.body.note ?? null, existing.id);
    }
  });
  S.logActivity(req.event.id, g ? g.id : null, 'envelope', no + (amount != null ? ` Rp${amount}` : ''));
  return { ok: true, envelope: envelopeInfo(req.event.id, no) };
}));

// Untuk layar sambutan (TV di pintu masuk) dan ringkasan di scanner.
r.get('/staff/:slug/feed', A.requireStaff, wrap(req => {
  const since = parseInt(req.query.since, 10) || 0;
  const recent = all(`SELECT a.id, a.action, a.detail, a.created_at, g.name, g.category, g.side, t.name AS table_name, g.session
    FROM activity a JOIN guests g ON g.id = a.guest_id LEFT JOIN seat_tables t ON t.id = g.table_id
    WHERE a.event_id = ? AND a.action = 'checkin' AND a.id > ? ORDER BY a.id DESC LIMIT 12`, req.event.id, since);
  const s = get(`SELECT COUNT(*) AS guests, COALESCE(SUM(checkin_at IS NOT NULL),0) AS checked_in,
    COALESCE(SUM(checkin_pax),0) AS pax_arrived, COALESCE(SUM(CASE WHEN rsvp_status='hadir' THEN rsvp_pax ELSE 0 END),0) AS pax_expected,
    COALESCE(SUM(souvenir_at IS NOT NULL),0) AS souvenir_given FROM guests WHERE event_id = ?`, req.event.id);
  const env = get("SELECT COUNT(*) AS n FROM gifts WHERE event_id = ? AND method = 'amplop'", req.event.id).n;
  return { recent, stats: { ...s, envelopes: env } };
}));

module.exports = r;
