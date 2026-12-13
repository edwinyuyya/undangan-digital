// Tiga peran:
//  - admin  : pemilik bisnis, akses semua acara (password ADMIN_PASSWORD)
//  - client : pemilik acara (mempelai/keluarga), hanya acaranya sendiri (slug + PIN klien)
//  - staff  : petugas penerima tamu/souvenir di lokasi, hanya scanner (slug + PIN petugas)
const crypto = require('crypto');
const U = require('./util');
const S = require('./services');

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';
const AUTH_COOKIE = 'ud_auth';
const staffCookie = eventId => 'ud_staff_' + eventId;

function safeEqual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function setCookie(res, name, value, req, maxAgeH = 24 * 7) {
  const secure = req.secure ? '; Secure' : '';
  res.append('Set-Cookie', `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeH * 3600}${secure}`);
}
function clearCookie(res, name) {
  res.append('Set-Cookie', `${name}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

// Pembatas percobaan login sederhana (per IP) supaya PIN 6 digit tidak mudah ditebak.
const attempts = new Map();
function throttle(req) {
  const key = req.ip;
  const now = Date.now();
  const a = (attempts.get(key) || []).filter(t => now - t < 15 * 60e3);
  if (a.length >= 10) throw S.httpError(429, 'Terlalu banyak percobaan. Coba lagi 15 menit lagi.');
  a.push(now); attempts.set(key, a);
}

function session(req) {
  req.cookies = req.cookies || U.parseCookies(req.headers.cookie);
  return U.verify(req.cookies[AUTH_COOKIE]);
}

async function login(req, res) {
  throttle(req);
  const { mode, password, slug, pin } = req.body || {};
  if (mode === 'admin') {
    if (!safeEqual(password || '', ADMIN_PASSWORD)) throw S.httpError(401, 'Password salah');
    setCookie(res, AUTH_COOKIE, U.sign({ role: 'admin' }), req);
    return { role: 'admin' };
  }
  const ev = await S.eventBySlug(String(slug || '').trim().toLowerCase());
  if (mode === 'client') {
    if (!ev || !safeEqual(pin || '', ev.client_pin)) throw S.httpError(401, 'Kode acara atau PIN klien salah');
    setCookie(res, AUTH_COOKIE, U.sign({ role: 'client', eventId: ev.id }), req);
    return { role: 'client', eventId: ev.id };
  }
  if (mode === 'staff') {
    if (!ev || !safeEqual(pin || '', ev.staff_pin)) throw S.httpError(401, 'PIN petugas salah');
    setCookie(res, staffCookie(ev.id), U.sign({ role: 'staff', eventId: ev.id }, 24), req, 24);
    return { role: 'staff', eventId: ev.id };
  }
  throw S.httpError(400, 'Mode login tidak dikenal');
}

function logout(req, res) {
  clearCookie(res, AUTH_COOKIE);
  res.json({ ok: true });
}

function requireAdmin(req, res, next) {
  const s = session(req);
  if (!s || s.role !== 'admin') return res.status(403).json({ error: 'Khusus admin' });
  req.auth = s; next();
}

// Admin atau klien pemilik acara :id
const requireEventAccess = S.mw(async (req, res, next) => {
  const s = session(req);
  if (!s) return res.status(401).json({ error: 'Silakan login' });
  const ev = await S.eventById(req.params.id);
  if (!ev) return res.status(404).json({ error: 'Acara tidak ditemukan' });
  if (s.role !== 'admin' && !(s.role === 'client' && s.eventId === ev.id))
    return res.status(403).json({ error: 'Tidak punya akses ke acara ini' });
  req.auth = s; req.event = ev; next();
});

// Petugas lokasi (atau admin/klien acara tersebut) untuk acara :slug
const requireStaff = S.mw(async (req, res, next) => {
  const ev = await S.eventBySlug(req.params.slug);
  if (!ev) return res.status(404).json({ error: 'Acara tidak ditemukan' });
  const s = session(req);
  const st = U.verify(req.cookies[staffCookie(ev.id)]);
  const ok = (st && st.eventId === ev.id) || (s && (s.role === 'admin' || (s.role === 'client' && s.eventId === ev.id)));
  if (!ok) return res.status(401).json({ error: 'Masukkan PIN petugas', need_pin: true });
  req.event = ev; next();
});

module.exports = { login, logout, session, requireAdmin, requireEventAccess, requireStaff };
