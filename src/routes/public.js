// Halaman & API yang dibuka tamu: undangan, RSVP, ucapan, konfirmasi hadiah, QR.
const express = require('express');
const fs = require('fs');
const path = require('path');
const QRCode = require('qrcode');
const { all, get, run } = require('../db');
const S = require('../services');

const r = express.Router();
const wrap = S.wrap;

// Pembatas sederhana untuk form publik (per IP).
const hits = new Map();
function limit(req, max = 20) {
  const now = Date.now(), k = req.ip;
  const a = (hits.get(k) || []).filter(t => now - t < 60e3);
  if (a.length >= max) throw S.httpError(429, 'Terlalu sering. Coba lagi sebentar lagi.');
  a.push(now); hits.set(k, a);
}

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const jsonForScript = o => JSON.stringify(o).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, '');

function publicEvent(e) {
  const c = { ...e.content };
  return {
    slug: e.slug, type: e.type, title: e.title, theme: e.theme, content: c,
    settings: {
      rsvp_open: e.settings.rsvp_open, rsvp_deadline: e.settings.rsvp_deadline,
      show_gifts: e.settings.show_gifts, show_wishes: e.settings.show_wishes,
      pass_before_rsvp: e.settings.pass_before_rsvp, public_link_rsvp: e.settings.public_link_rsvp,
      brand: e.settings.brand,
    },
  };
}

// ---------- Halaman undangan ----------
let inviteTpl;
const INVITE_TPL = () => inviteTpl || (inviteTpl = fs.readFileSync(require('../util').publicPath('invite', 'invite.html'), 'utf8'));

const renderInvite = S.mw(async (req, res) => {
  const e = await S.eventBySlug(req.params.slug);
  if (!e) return res.status(404).send('Undangan tidak ditemukan');
  let guest = null;
  if (req.params.code) {
    guest = await S.guestByCode(e.id, req.params.code);
    if (!guest) return res.status(404).send('Link undangan tidak valid. Periksa kembali link yang Anda terima.');
    const preview = req.query.preview === '1';
    if (!preview) {
      if (!guest.opened_at) await S.logActivity(e.id, guest.id, 'open');
      await run('UPDATE guests SET opened_at = COALESCE(opened_at, now_wib()), open_count = open_count + 1 WHERE id = ?', guest.id);
    }
  }
  const c = e.content;
  const theme = req.query.theme && /^[a-z0-9-]+$/.test(req.query.theme) ? req.query.theme : e.theme;
  const base = req.app.locals.baseUrl(req);
  const first = (c.sessions || [])[0] || {};
  const title = `${c.headline || e.title} — ${c.display_names || e.title}`;
  const desc = guest ? `Kepada Yth. ${guest.name}. ${first.date ? 'Hari/tanggal: ' + first.date + '. ' : ''}Buka untuk detail acara & konfirmasi kehadiran.`
    : (c.opening || '').slice(0, 160);
  const data = { event: publicEvent(e), guest: S.guestPublic(guest, e), base };
  const html = INVITE_TPL()
    .replace(/{{TITLE}}/g, esc(title))
    .replace(/{{DESC}}/g, esc(desc))
    .replace(/{{IMAGE}}/g, esc(c.cover_image || ''))
    .replace(/{{URL}}/g, esc(base + req.originalUrl))
    .replace(/{{THEME}}/g, esc(theme))
    .replace(/{{TYPE}}/g, esc(e.type))
    .replace('{{DATA}}', jsonForScript(data));
  res.setHeader('Cache-Control', 'no-store');
  res.send(html);
});
r.get('/i/:slug', renderInvite);
r.get('/i/:slug/:code([A-Za-z0-9]{4,10})', renderInvite);

// File kalender (.ics) untuk tombol "Simpan ke kalender".
r.get('/i/:slug/kalender.ics', S.mw(async (req, res) => {
  const e = await S.eventBySlug(req.params.slug);
  if (!e) return res.status(404).end();
  const s = (e.content.sessions || [])[Number(req.query.s) || 0];
  if (!s || !s.date) return res.status(404).send('Tanggal belum diisi');
  const dt = (d, t) => d.replace(/-/g, '') + 'T' + (t || '00:00').replace(':', '') + '00';
  const clean = v => String(v || '').replace(/[,;\\]/g, m => '\\' + m).replace(/\n/g, '\\n');
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//undangan-digital//ID', 'BEGIN:VEVENT',
    `UID:${e.slug}-${req.query.s || 0}@undangan`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    `DTSTART;TZID=Asia/Jakarta:${dt(s.date, s.start)}`, `DTEND;TZID=Asia/Jakarta:${dt(s.date, s.end || s.start)}`,
    `SUMMARY:${clean(s.name + ' — ' + (e.content.display_names || e.title))}`,
    `LOCATION:${clean([s.venue, s.address].filter(Boolean).join(', '))}`,
    'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', 'DESCRIPTION:Pengingat acara', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${e.slug}.ics"`);
  res.send(ics);
}));

// Halaman "kartu masuk" (yang terbuka bila QR dipindai pakai kamera HP biasa).
r.get('/p/:code', S.mw(async (req, res) => {
  const g = await get(`${S.GUEST_SELECT} WHERE g.code = ?`, String(req.params.code).toUpperCase());
  if (!g) return res.status(404).send('Kode tidak ditemukan');
  const e = await S.eventById(g.event_id);
  res.redirect(302, `/i/${e.slug}/${g.code}#pass`);
}));

// QR dalam format SVG. Hanya untuk kode tamu yang ada atau stiker amplop.
// QR menuju scanner petugas (untuk panduan penerima tamu)
r.get('/qr/scan/:slug.svg', async (req, res, next) => {
  try {
    const e = await S.eventBySlug(req.params.slug);
    if (!e) return res.status(404).end();
    const svg = await QRCode.toString(`${req.app.locals.baseUrl(req)}/scan/${e.slug}`, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(svg);
  } catch (e) { next(e); }
});

r.get('/qr/:text.svg', async (req, res, next) => {
  try {
    const t = String(req.params.text).toUpperCase();
    let content;
    if (/^AMP-\d{4,5}$/.test(t)) content = t;
    else if (/^[A-Z0-9]{4,10}$/.test(t) && await get('SELECT 1 FROM guests WHERE code = ?', t)) content = `${req.app.locals.baseUrl(req)}/p/${t}`;
    else return res.status(404).end();
    const svg = await QRCode.toString(content, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(svg);
  } catch (e) { next(e); }
});

// ---------- API tamu ----------
async function eventAndGuest(req, needGuest = true) {
  const e = await S.eventBySlug(req.params.slug);
  if (!e) throw S.httpError(404, 'Acara tidak ditemukan');
  const code = (req.body && req.body.code) || req.query.code;
  const g = code ? await S.guestByCode(e.id, code) : null;
  if (needGuest && !g) throw S.httpError(403, 'Kode undangan tidak valid');
  return { e, g };
}

function rsvpClosed(e) {
  if (!e.settings.rsvp_open) return true;
  return e.settings.rsvp_deadline && new Date() > new Date(e.settings.rsvp_deadline + 'T23:59:59+07:00');
}

r.post('/api/public/:slug/rsvp', wrap(async req => {
  limit(req);
  const { e, g } = await eventAndGuest(req);
  if (rsvpClosed(e)) throw S.httpError(400, 'Konfirmasi kehadiran sudah ditutup. Silakan hubungi pengundang.');
  const b = req.body;
  const status = ['hadir', 'tidak', 'ragu'].includes(b.status) ? b.status : null;
  if (!status) throw S.httpError(400, 'Pilih status kehadiran');
  const pax = status === 'tidak' ? 0 : Math.max(1, Math.min(g.pax_quota, parseInt(b.pax, 10) || 1));
  await run('UPDATE guests SET rsvp_status = ?, rsvp_pax = ?, dietary = ?, rsvp_at = now_wib() WHERE id = ?',
    status, pax, String(b.dietary || '').slice(0, 200), g.id);
  if (b.message && String(b.message).trim())
    await run('INSERT INTO wishes (event_id, guest_id, name, message) VALUES (?,?,?,?)', e.id, g.id, g.name, String(b.message).trim().slice(0, 600));
  await S.logActivity(e.id, g.id, 'rsvp', `${status} ${pax} org`);
  return { guest: S.guestPublic(await S.guestById(g.id), e) };
}));

// Link umum (tanpa kode): tamu mendaftar sendiri bila diizinkan.
r.post('/api/public/:slug/register', wrap(async req => {
  limit(req, 5);
  const { e } = await eventAndGuest(req, false);
  if (!e.settings.public_link_rsvp || rsvpClosed(e)) throw S.httpError(403, 'Pendaftaran tidak dibuka untuk link umum');
  const name = String(req.body.name || '').trim();
  if (name.length < 2) throw S.httpError(400, 'Isi nama Anda');
  const g = await S.createGuest(e.id, { name, phone: req.body.phone, pax_quota: 2, notes: 'Daftar mandiri' });
  return { code: g.code };
}));

r.get('/api/public/:slug/wishes', wrap(async req => {
  const e = await S.eventBySlug(req.params.slug);
  if (!e) throw S.httpError(404, 'Acara tidak ditemukan');
  return all('SELECT name, message, created_at FROM wishes WHERE event_id = ? AND hidden = 0 ORDER BY id DESC LIMIT 200', e.id);
}));

r.post('/api/public/:slug/wishes', wrap(async req => {
  limit(req, 6);
  const { e, g } = await eventAndGuest(req, false);
  if (!e.settings.show_wishes) throw S.httpError(403, 'Ucapan dinonaktifkan');
  const name = g ? g.name : String(req.body.name || '').trim().slice(0, 80);
  const message = String(req.body.message || '').trim().slice(0, 600);
  if (!name || !message) throw S.httpError(400, 'Nama dan ucapan wajib diisi');
  await run('INSERT INTO wishes (event_id, guest_id, name, message) VALUES (?,?,?,?)', e.id, g ? g.id : null, name, message);
  return { ok: true };
}));

// Tamu mengonfirmasi sudah transfer -> masuk sebagai "klaim", dicek admin dengan mutasi rekening.
r.post('/api/public/:slug/gift', wrap(async req => {
  limit(req, 6);
  const { e, g } = await eventAndGuest(req, false);
  const b = req.body;
  const amount = parseInt(String(b.amount || '').replace(/\D/g, ''), 10) || null;
  const sender = g ? g.name : String(b.sender_name || '').trim().slice(0, 80);
  if (!sender) throw S.httpError(400, 'Isi nama pengirim');
  await run(`INSERT INTO gifts (event_id, guest_id, method, amount, account, sender_name, note, status)
       VALUES (?,?,?,?,?,?,?, 'klaim')`, e.id, g ? g.id : null, b.method === 'kado' ? 'kado' : 'transfer',
    amount, String(b.account || '').slice(0, 120), sender, String(b.note || '').slice(0, 300));
  return { ok: true };
}));

module.exports = r;
