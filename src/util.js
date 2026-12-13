const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// Kode tamu: tanpa huruf/angka yang mirip (0/O, 1/I/L) supaya mudah diketik manual.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function randomCode(len = 6) {
  const bytes = crypto.randomBytes(len);
  let s = '';
  for (let i = 0; i < len; i++) s += ALPHABET[bytes[i] % ALPHABET.length];
  return s;
}
function randomPin(len = 6) {
  let s = '';
  for (let i = 0; i < len; i++) s += crypto.randomInt(0, 10);
  return s;
}

function slugify(s) {
  return String(s || '').toLowerCase()
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' dan ')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'acara';
}

// 0812-3456-789 / +62 812... -> 628123456789 (format wa.me)
function normalizePhone(p) {
  let d = String(p || '').replace(/[^\d]/g, '');
  if (!d) return '';
  if (d.startsWith('0')) d = '62' + d.slice(1);
  else if (d.startsWith('8')) d = '62' + d;
  return d;
}

// CSV sederhana: mendukung pemisah koma atau titik koma, dan nilai bertanda kutip.
function parseCSV(text) {
  text = String(text || '').replace(/^﻿/, '');
  const firstLine = text.split(/\r?\n/)[0] || '';
  const sep = (firstLine.split(';').length > firstLine.split(',').length) ? ';' : ',';
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(x => String(x).trim() !== ''));
}
function toCSV(rows) {
  return rows.map(r => r.map(v => {
    const s = v == null ? '' : String(v);
    return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }).join(',')).join('\n');
}

// Token bertanda tangan HMAC untuk cookie sesi (tanpa library tambahan).
// Kunci diambil dari env SECRET, atau dibuat sekali dan disimpan di tabel app_secrets
// supaya sama di semua instance server/fungsi.
let SECRET = process.env.SECRET || null;
async function initSecret() {
  if (SECRET) return;
  const { get, run } = require('./db');
  const row = await get("SELECT value FROM app_secrets WHERE name = 'cookie'");
  if (row) { SECRET = row.value; return; }
  await run("INSERT INTO app_secrets (name, value) VALUES ('cookie', ?) ON CONFLICT (name) DO NOTHING", crypto.randomBytes(32).toString('hex'));
  SECRET = (await get("SELECT value FROM app_secrets WHERE name = 'cookie'")).value;
}
function sign(payload, ttlHours = 24 * 7) {
  const body = Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + ttlHours * 3600e3 })).toString('base64url');
  const mac = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  return body + '.' + mac;
}
function verify(token) {
  if (!token || !token.includes('.')) return null;
  const [body, mac] = token.split('.');
  const expect = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  if (mac.length !== expect.length || !crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(expect))) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString());
    return p.exp > Date.now() ? p : null;
  } catch { return null; }
}
function parseCookies(header) {
  const out = {};
  String(header || '').split(';').forEach(part => {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  });
  return out;
}

const DEFAULT_SETTINGS = {
  rsvp_open: true,
  rsvp_deadline: '',
  show_table: true,
  show_gifts: true,
  show_wishes: true,
  pass_before_rsvp: false,          // tampilkan QR masuk walau belum RSVP
  souvenir_requires_checkin: true,
  public_link_rsvp: false,          // link umum (tanpa kode) boleh RSVP & daftar sendiri
  brand: 'Undangan Digital',
  wa_template:
    'Kepada Yth.\nBapak/Ibu/Saudara/i *{nama}*\n\n' +
    'Tanpa mengurangi rasa hormat, kami mengundang Anda untuk hadir di acara *{acara}*.\n\n' +
    'Info lengkap, konfirmasi kehadiran, dan QR masuk:\n{link}\n\n' +
    'Merupakan kebahagiaan bagi kami apabila Anda berkenan hadir. Terima kasih.',
};

const CATEGORIES = ['reguler', 'vip', 'vvip', 'keluarga'];
const SIDES = ['bersama', 'pria', 'wanita'];

function parseEvent(row) {
  if (!row) return null;
  const e = { ...row };
  try { e.content = JSON.parse(row.content || '{}'); } catch { e.content = {}; }
  try { e.settings = { ...DEFAULT_SETTINGS, ...JSON.parse(row.settings || '{}') }; } catch { e.settings = { ...DEFAULT_SETTINGS }; }
  return e;
}

// Lokasi file di folder public/. Saat dibundel (mis. Netlify Function) __dirname berubah,
// jadi dicoba beberapa kemungkinan.
function publicPath(...parts) {
  const dir = typeof __dirname === 'string' ? __dirname : null;
  const roots = [dir && path.join(dir, '..', 'public'), dir && path.join(dir, '..', '..', 'public'), path.join(process.cwd(), 'public'),
    process.env.LAMBDA_TASK_ROOT && path.join(process.env.LAMBDA_TASK_ROOT, 'public')].filter(Boolean);
  for (const r of roots) { const f = path.join(r, ...parts); if (fs.existsSync(f)) return f; }
  return path.join(roots[0], ...parts);
}

function themes() {
  const dir = publicPath('themes');
  return fs.readdirSync(dir).filter(f => f.endsWith('.css')).map(f => f.replace(/\.css$/, ''));
}

module.exports = {
  randomCode, randomPin, slugify, normalizePhone, parseCSV, toCSV,
  publicPath, initSecret, sign, verify, parseCookies, DEFAULT_SETTINGS, CATEGORIES, SIDES, parseEvent, themes,
};
