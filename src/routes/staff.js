// API petugas di lokasi: scan QR untuk check-in, amplop, dan souvenir; layar sambutan.
const express = require('express');
const { all, get, run, tx } = require('../db');
const S = require('../services');
const A = require('../auth');

const r = express.Router();
const wrap = S.wrap;

r.post('/staff/:slug/login', wrap(async (req, res) => {
  req.body = { ...(req.body || {}), mode: 'staff', slug: req.params.slug };
  await A.login(req, res);
  return { ok: true };
}));

r.get('/staff/:slug/info', A.requireStaff, wrap(req => {
  const e = req.event;
  return { title: e.title, slug: e.slug, type: e.type, names: e.content.display_names || e.title,
    souvenir_requires_checkin: e.settings.souvenir_requires_checkin };
}));

async function staffGuest(g) {
  if (!g) return null;
  const envs = await all("SELECT envelope_no, amount FROM gifts WHERE guest_id = ? AND method = 'amplop' ORDER BY id", g.id);
  return {
    id: g.id, code: g.code, name: g.name, category: g.category, side: g.side, pax_quota: g.pax_quota,
    session: g.session, table: g.table_name || '', table_zone: g.table_zone || '', notes: g.notes,
    rsvp_status: g.rsvp_status, rsvp_pax: g.rsvp_pax, dietary: g.dietary,
    checkin_at: g.checkin_at, checkin_pax: g.checkin_pax, souvenir_at: g.souvenir_at, souvenir_qty: g.souvenir_qty,
    envelopes: envs,
  };
}

async function envelopeInfo(eventId, no) {
  const env = await get(`SELECT gf.*, g.code AS guest_code FROM gifts gf LEFT JOIN guests g ON g.id = gf.guest_id
                   WHERE gf.event_id = ? AND gf.envelope_no = ?`, eventId, no);
  return {
    envelope_no: no, registered: !!env, amount: env ? env.amount : null, note: env ? env.note : '',
    guest: env && env.guest_code ? await staffGuest(await S.guestByCode(eventId, env.guest_code)) : null,
  };
}

// Satu pintu untuk hasil scan: tamu atau stiker amplop.
r.get('/staff/:slug/scan', A.requireStaff, wrap(async req => {
  const p = S.parseScan(req.query.text);
  if (p.type === 'envelope') return { type: 'envelope', envelope: await envelopeInfo(req.event.id, p.value) };
  if (p.type === 'guest') {
    const g = await S.guestByCode(req.event.id, p.value);
    if (!g) {
      const other = await get('SELECT 1 FROM guests WHERE code = ?', p.value);
      throw S.httpError(404, other ? 'QR ini milik undangan acara lain' : 'Kode tamu tidak ditemukan');
    }
    return { type: 'guest', guest: await staffGuest(g) };
  }
  throw S.httpError(400, 'QR tidak dikenali');
}));

r.get('/staff/:slug/search', A.requireStaff, wrap(async req => {
  const q = String(req.query.q || '').trim();
  if (q.length < 2) return [];
  const rows = await all(`${S.GUEST_SELECT} WHERE g.event_id = ? AND (g.name ILIKE ? OR g.code = ? OR g.phone LIKE ?)
              ORDER BY lower(g.name) LIMIT 20`, req.event.id, `%${q}%`, q.toUpperCase(), `%${q}%`);
  return Promise.all(rows.map(staffGuest));
}));

async function guestFor(req) {
  const g = await S.guestByCode(req.event.id, req.body.code);
  if (!g) throw S.httpError(404, 'Tamu tidak ditemukan');
  return g;
}

r.post('/staff/:slug/checkin', A.requireStaff, wrap(async req => {
  const g = await guestFor(req);
  const pax = Math.max(1, Math.min(50, parseInt(req.body.pax, 10) || g.rsvp_pax || 1));
  // Kondisi "checkin_at IS NULL" mencegah check-in ganda bila dua petugas memindai bersamaan.
  const res = await run('UPDATE guests SET checkin_at = now_wib(), checkin_pax = ? WHERE id = ? AND checkin_at IS NULL', pax, g.id);
  if (!res.changes) return { already: true, guest: await staffGuest(await S.guestById(g.id)) };
  await S.logActivity(req.event.id, g.id, 'checkin', `${pax} org`);
  return { ok: true, over_quota: pax > g.pax_quota, guest: await staffGuest(await S.guestById(g.id)) };
}));

// Tamu tanpa undangan/QR (walk-in): dicatat langsung dan check-in.
r.post('/staff/:slug/walkin', A.requireStaff, wrap(async req => {
  const name = String(req.body.name || '').trim();
  if (!name) throw S.httpError(400, 'Isi nama tamu');
  const pax = Math.max(1, Math.min(50, parseInt(req.body.pax, 10) || 1));
  const g = await S.createGuest(req.event.id, { name, pax_quota: pax, category: req.body.category, side: req.body.side, notes: 'Walk-in' });
  await run("UPDATE guests SET checkin_at = now_wib(), checkin_pax = ?, rsvp_status = 'hadir', rsvp_pax = ? WHERE id = ?", pax, pax, g.id);
  await S.logActivity(req.event.id, g.id, 'checkin', `walk-in ${pax} org`);
  return { ok: true, guest: await staffGuest(await S.guestById(g.id)) };
}));

r.post('/staff/:slug/souvenir', A.requireStaff, wrap(async req => {
  const g = await guestFor(req);
  if (g.souvenir_at) return { already: true, guest: await staffGuest(g) };
  if (req.event.settings.souvenir_requires_checkin && !g.checkin_at)
    throw S.httpError(400, 'Tamu belum check-in. Arahkan ke meja penerima tamu dulu.');
  const qty = Math.max(1, Math.min(20, parseInt(req.body.qty, 10) || 1));
  const res = await run('UPDATE guests SET souvenir_at = now_wib(), souvenir_qty = ? WHERE id = ? AND souvenir_at IS NULL', qty, g.id);
  if (!res.changes) return { already: true, guest: await staffGuest(await S.guestById(g.id)) };
  await S.logActivity(req.event.id, g.id, 'souvenir', `${qty} pcs`);
  return { ok: true, guest: await staffGuest(await S.guestById(g.id)) };
}));

// Daftarkan / perbarui amplop: tautkan nomor stiker ke tamu, dan/atau isi nominal saat dihitung.
r.post('/staff/:slug/envelope', A.requireStaff, wrap(async req => {
  const p = S.parseScan(req.body.envelope_no);
  if (p.type !== 'envelope') throw S.httpError(400, 'Nomor amplop tidak valid (contoh: AMP-0007)');
  const no = p.value;
  const g = req.body.code ? await S.guestByCode(req.event.id, req.body.code) : null;
  if (req.body.code && !g) throw S.httpError(404, 'Tamu tidak ditemukan');
  const amount = req.body.amount !== undefined && req.body.amount !== ''
    ? parseInt(String(req.body.amount).replace(/\D/g, ''), 10) : null;
  await tx(async () => {
    await run(`INSERT INTO gifts (event_id, method, envelope_no, status) VALUES (?, 'amplop', ?, 'diterima')
               ON CONFLICT (event_id, envelope_no) DO NOTHING`, req.event.id, no);
    const existing = await get('SELECT * FROM gifts WHERE event_id = ? AND envelope_no = ? FOR UPDATE', req.event.id, no);
    if (g && existing.guest_id && existing.guest_id !== g.id && !req.body.force)
      throw S.httpError(409, `Amplop ${no} sudah tercatat atas nama tamu lain`);
    await run(`UPDATE gifts SET guest_id = COALESCE(?, guest_id), sender_name = COALESCE(?, sender_name),
         amount = COALESCE(?, amount), note = COALESCE(?, note) WHERE id = ?`,
      g ? g.id : null, g ? g.name : null, Number.isFinite(amount) ? amount : null, req.body.note ?? null, existing.id);
  });
  await S.logActivity(req.event.id, g ? g.id : null, 'envelope', no + (Number.isFinite(amount) ? ` Rp${amount}` : ''));
  return { ok: true, envelope: await envelopeInfo(req.event.id, no) };
}));

// Untuk layar sambutan (TV di pintu masuk) dan ringkasan di scanner.
r.get('/staff/:slug/feed', A.requireStaff, wrap(async req => {
  const since = parseInt(req.query.since, 10) || 0;
  const [recent, s, env] = await Promise.all([
    all(`SELECT a.id, a.action, a.detail, a.created_at, g.name, g.category, g.side, t.name AS table_name, g.session
      FROM activity a JOIN guests g ON g.id = a.guest_id LEFT JOIN seat_tables t ON t.id = g.table_id
      WHERE a.event_id = ? AND a.action = 'checkin' AND a.id > ? ORDER BY a.id DESC LIMIT 12`, req.event.id, since),
    get(`SELECT COUNT(*) AS guests, COUNT(checkin_at) AS checked_in,
      COALESCE(SUM(checkin_pax),0) AS pax_arrived, COALESCE(SUM(rsvp_pax) FILTER (WHERE rsvp_status='hadir'),0) AS pax_expected,
      COUNT(souvenir_at) AS souvenir_given FROM guests WHERE event_id = ?`, req.event.id),
    get("SELECT COUNT(*) AS n FROM gifts WHERE event_id = ? AND method = 'amplop'", req.event.id),
  ]);
  return { recent, stats: { ...s, envelopes: env.n } };
}));

module.exports = r;
