// API dashboard: dipakai admin (semua acara) dan klien (acaranya sendiri).
const express = require('express');
const { all, get, run, tx } = require('../db');
const U = require('../util');
const S = require('../services');
const A = require('../auth');
const { TEMPLATES, DEFAULT_THEME } = require('../templates');

const r = express.Router();
const wrap = fn => (req, res, next) => { try { const out = fn(req, res); if (out !== undefined) res.json(out); } catch (e) { next(e); } };

r.post('/auth/login', wrap(req => A.login(req, req.res)));
r.post('/auth/logout', (req, res) => A.logout(req, res));
r.get('/admin/me', wrap(req => {
  const s = A.session(req);
  if (!s) throw S.httpError(401, 'Belum login');
  return { role: s.role, eventId: s.eventId || null };
}));
r.get('/admin/themes', wrap(() => U.themes()));

// ---------- Acara ----------
function eventOut(e) {
  return { ...e, stats: undefined };
}

r.get('/admin/events', wrap(req => {
  const s = A.session(req);
  if (!s) throw S.httpError(401, 'Silakan login');
  const rows = s.role === 'admin'
    ? all('SELECT * FROM events ORDER BY id DESC')
    : all('SELECT * FROM events WHERE id = ?', s.eventId);
  return rows.map(row => {
    const e = U.parseEvent(row);
    const st = get(`SELECT COUNT(*) AS guests, COALESCE(SUM(rsvp_status='hadir'),0) AS rsvp_yes,
      COALESCE(SUM(checkin_at IS NOT NULL),0) AS checked_in FROM guests WHERE event_id = ?`, e.id);
    const first = (e.content.sessions || [])[0] || {};
    return { id: e.id, slug: e.slug, title: e.title, type: e.type, theme: e.theme, date: first.date || '', ...st };
  });
}));

function uniqueSlug(base, exceptId = 0) {
  let slug = U.slugify(base), i = 2;
  while (get('SELECT 1 FROM events WHERE slug = ? AND id != ?', slug, exceptId)) slug = U.slugify(base) + '-' + i++;
  return slug;
}

r.post('/admin/events', A.requireAdmin, wrap(req => {
  const { title, type = 'wedding', theme } = req.body || {};
  if (!title) throw S.httpError(400, 'Judul acara wajib diisi');
  const t = TEMPLATES[type] ? type : 'other';
  const slug = uniqueSlug(req.body.slug || title);
  const res = run(`INSERT INTO events (slug, type, title, theme, staff_pin, client_pin, content, settings)
    VALUES (?,?,?,?,?,?,?,?)`, slug, t, String(title).slice(0, 120), theme || DEFAULT_THEME[t],
    U.randomPin(6), U.randomPin(6), JSON.stringify(TEMPLATES[t]()), JSON.stringify({}));
  return S.eventById(res.lastInsertRowid);
}));

// "Role model": salin acara (konten, tema, pengaturan, daftar meja) untuk klien baru.
r.post('/admin/events/:id/duplicate', A.requireAdmin, A.requireEventAccess, wrap(req => {
  const src = req.event;
  const title = (req.body && req.body.title) || src.title + ' (salinan)';
  return tx(() => {
    const res = run(`INSERT INTO events (slug, type, title, theme, staff_pin, client_pin, content, settings)
      VALUES (?,?,?,?,?,?,?,?)`, uniqueSlug(req.body.slug || title), src.type, title, src.theme,
      U.randomPin(6), U.randomPin(6), JSON.stringify(src.content), JSON.stringify(src.settings));
    const id = res.lastInsertRowid;
    for (const t of all('SELECT * FROM seat_tables WHERE event_id = ?', src.id))
      run('INSERT INTO seat_tables (event_id, name, capacity, zone) VALUES (?,?,?,?)', id, t.name, t.capacity, t.zone);
    return S.eventById(id);
  });
}));

r.get('/admin/events/:id', A.requireEventAccess, wrap(req => eventOut(req.event)));

r.put('/admin/events/:id', A.requireEventAccess, wrap(req => {
  const e = req.event, b = req.body || {};
  const isAdmin = req.auth.role === 'admin';
  const title = b.title != null ? String(b.title).slice(0, 120) : e.title;
  const theme = b.theme && U.themes().includes(b.theme) ? b.theme : e.theme;
  const type = b.type && TEMPLATES[b.type] ? b.type : e.type;
  const content = b.content && typeof b.content === 'object' ? b.content : e.content;
  const settings = b.settings && typeof b.settings === 'object' ? { ...e.settings, ...b.settings } : e.settings;
  const staff_pin = b.staff_pin && /^\d{4,8}$/.test(b.staff_pin) ? b.staff_pin : e.staff_pin;
  let slug = e.slug, client_pin = e.client_pin;
  if (isAdmin && b.slug && U.slugify(b.slug) !== e.slug) slug = uniqueSlug(b.slug, e.id);
  if (isAdmin && b.client_pin && /^\d{4,8}$/.test(b.client_pin)) client_pin = b.client_pin;
  run(`UPDATE events SET title=?, theme=?, type=?, content=?, settings=?, staff_pin=?, slug=?, client_pin=? WHERE id=?`,
    title, theme, type, JSON.stringify(content), JSON.stringify(settings), staff_pin, slug, client_pin, e.id);
  return S.eventById(e.id);
}));

r.delete('/admin/events/:id', A.requireAdmin, A.requireEventAccess, wrap(req => {
  run('DELETE FROM events WHERE id = ?', req.event.id);
  return { ok: true };
}));

r.get('/admin/events/:id/stats', A.requireEventAccess, wrap(req => S.stats(req.event.id)));

r.get('/admin/events/:id/activity', A.requireEventAccess, wrap(req => all(`
  SELECT a.*, g.name AS guest_name, g.code AS guest_code FROM activity a
  LEFT JOIN guests g ON g.id = a.guest_id WHERE a.event_id = ? ORDER BY a.id DESC LIMIT 100`, req.event.id)));

// ---------- Tamu ----------
r.get('/admin/events/:id/guests', A.requireEventAccess, wrap(req => {
  const { q = '', category = '', side = '', status = '', table = '' } = req.query;
  const where = ['g.event_id = ?'], p = [req.event.id];
  if (q) { where.push('(g.name LIKE ? OR g.phone LIKE ? OR g.code LIKE ?)'); p.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  if (category) { where.push('g.category = ?'); p.push(category); }
  if (side) { where.push('g.side = ?'); p.push(side); }
  if (table === 'none') where.push('g.table_id IS NULL');
  else if (table) { where.push('g.table_id = ?'); p.push(Number(table)); }
  if (status === 'checkin') where.push('g.checkin_at IS NOT NULL');
  else if (status === 'belum_datang') where.push("g.checkin_at IS NULL AND g.rsvp_status != 'tidak'");
  else if (status === 'belum_kirim') where.push('g.sent_at IS NULL');
  else if (status) { where.push('g.rsvp_status = ?'); p.push(status); }
  return all(`${S.GUEST_SELECT} WHERE ${where.join(' AND ')} ORDER BY g.name COLLATE NOCASE`, ...p);
}));

r.post('/admin/events/:id/guests', A.requireEventAccess, wrap(req => S.createGuest(req.event.id, req.body || {})));

function guestOf(req) {
  const g = S.guestById(req.params.gid);
  if (!g || g.event_id !== req.event.id) throw S.httpError(404, 'Tamu tidak ditemukan');
  return g;
}

r.put('/admin/events/:id/guests/:gid', A.requireEventAccess, wrap(req => {
  const g = guestOf(req);
  const d = S.cleanGuest(req.body || {}, true);
  if (d.table_id && !get('SELECT 1 FROM seat_tables WHERE id = ? AND event_id = ?', d.table_id, req.event.id)) d.table_id = null;
  const keys = Object.keys(d);
  if (keys.length) run(`UPDATE guests SET ${keys.map(k => k + ' = ?').join(', ')} WHERE id = ?`, ...keys.map(k => d[k]), g.id);
  return S.guestById(g.id);
}));

r.delete('/admin/events/:id/guests/:gid', A.requireEventAccess, wrap(req => {
  run('DELETE FROM guests WHERE id = ?', guestOf(req).id);
  return { ok: true };
}));

r.post('/admin/events/:id/guests/:gid/sent', A.requireEventAccess, wrap(req => {
  const g = guestOf(req);
  run("UPDATE guests SET sent_at = datetime('now','localtime') WHERE id = ?", g.id);
  return S.guestById(g.id);
}));

// Koreksi oleh admin: batalkan check-in / souvenir / RSVP yang salah input.
r.post('/admin/events/:id/guests/:gid/reset', A.requireEventAccess, wrap(req => {
  const g = guestOf(req);
  const what = req.body && req.body.what;
  if (what === 'checkin') run('UPDATE guests SET checkin_at = NULL, checkin_pax = 0 WHERE id = ?', g.id);
  else if (what === 'souvenir') run('UPDATE guests SET souvenir_at = NULL, souvenir_qty = 0 WHERE id = ?', g.id);
  else if (what === 'rsvp') run("UPDATE guests SET rsvp_status='pending', rsvp_pax=0, rsvp_at=NULL WHERE id = ?", g.id);
  else throw S.httpError(400, 'Pilihan reset tidak dikenal');
  S.logActivity(req.event.id, g.id, 'reset', what);
  return S.guestById(g.id);
}));

// Impor CSV/Excel (disimpan sebagai CSV). Kolom: nama, hp, kategori, pihak, kuota, sesi, meja, catatan
r.post('/admin/events/:id/import', A.requireEventAccess, wrap(req => {
  const rows = U.parseCSV((req.body && req.body.csv) || '');
  if (!rows.length) throw S.httpError(400, 'File kosong');
  const header = rows[0].map(h => h.trim().toLowerCase());
  const alias = {
    name: ['nama', 'name', 'nama tamu'], phone: ['hp', 'no hp', 'nomor', 'telepon', 'whatsapp', 'wa', 'phone'],
    category: ['kategori', 'category', 'jenis'], side: ['pihak', 'side', 'dari'], pax_quota: ['kuota', 'jumlah', 'pax', 'orang'],
    session: ['sesi', 'session'], table: ['meja', 'table'], notes: ['catatan', 'notes', 'keterangan'],
  };
  const idx = {};
  for (const [k, names] of Object.entries(alias)) idx[k] = header.findIndex(h => names.includes(h));
  const hasHeader = idx.name >= 0;
  if (!hasHeader) Object.assign(idx, { name: 0, phone: 1, category: 2, side: 3, pax_quota: 4, session: 5, table: 6, notes: 7 });
  const body = hasHeader ? rows.slice(1) : rows;
  const sideMap = { pria: 'pria', laki: 'pria', 'laki-laki': 'pria', cpp: 'pria', groom: 'pria', wanita: 'wanita', perempuan: 'wanita', cpw: 'wanita', bride: 'wanita' };
  let added = 0;
  const skipped = [];
  tx(() => {
    for (const row of body) {
      const val = k => (idx[k] >= 0 ? String(row[idx[k]] || '').trim() : '');
      if (!val('name')) { skipped.push(row.join(' | ')); continue; }
      let table_id = null;
      if (val('table')) {
        let t = get('SELECT id FROM seat_tables WHERE event_id = ? AND name = ?', req.event.id, val('table'));
        if (!t) t = { id: run('INSERT INTO seat_tables (event_id, name) VALUES (?,?)', req.event.id, val('table')).lastInsertRowid };
        table_id = t.id;
      }
      S.createGuest(req.event.id, {
        name: val('name'), phone: val('phone'), category: val('category').toLowerCase(),
        side: sideMap[val('side').toLowerCase()] || 'bersama', pax_quota: val('pax_quota') || 2,
        session: val('session'), table_id, notes: val('notes'),
      });
      added++;
    }
  });
  return { added, skipped };
}));

r.get('/admin/events/:id/export.csv', A.requireEventAccess, (req, res) => {
  const base = req.app.locals.baseUrl(req);
  const rows = all(`${S.GUEST_SELECT} WHERE g.event_id = ? ORDER BY g.name COLLATE NOCASE`, req.event.id);
  const csv = U.toCSV([
    ['kode', 'nama', 'hp', 'kategori', 'pihak', 'kuota', 'sesi', 'meja', 'rsvp', 'jumlah_rsvp', 'catatan_makanan',
      'dibuka', 'checkin', 'jumlah_datang', 'souvenir', 'link_undangan'],
    ...rows.map(g => [g.code, g.name, g.phone, g.category, g.side, g.pax_quota, g.session, g.table_name || '',
      g.rsvp_status, g.rsvp_pax, g.dietary, g.opened_at || '', g.checkin_at || '', g.checkin_pax, g.souvenir_at || '',
      `${base}/i/${req.event.slug}/${g.code}`]),
  ]);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="tamu-${req.event.slug}.csv"`);
  res.send('﻿' + csv);
});

// ---------- Meja ----------
r.get('/admin/events/:id/tables', A.requireEventAccess, wrap(req => S.stats(req.event.id).tables));
r.post('/admin/events/:id/tables', A.requireEventAccess, wrap(req => {
  const { name, capacity = 10, zone = '', count } = req.body || {};
  // Tambah banyak sekaligus: name = "Meja", count = 20 -> Meja 1..20
  const n = Math.min(200, parseInt(count, 10) || 0);
  if (n > 1) {
    tx(() => {
      const prefix = String(name || 'Meja').trim();
      const nums = all('SELECT name FROM seat_tables WHERE event_id = ?', req.event.id)
        .map(t => t.name.startsWith(prefix + ' ') ? parseInt(t.name.slice(prefix.length + 1), 10) : 0).filter(n => n > 0);
      const start = (nums.length ? Math.max(...nums) : 0) + 1;
      for (let i = 0; i < n; i++)
        run('INSERT OR IGNORE INTO seat_tables (event_id, name, capacity, zone) VALUES (?,?,?,?)',
          req.event.id, `${prefix} ${start + i}`, Number(capacity) || 10, zone);
    });
    return { ok: true };
  }
  if (!name) throw S.httpError(400, 'Nama meja wajib diisi');
  try {
    run('INSERT INTO seat_tables (event_id, name, capacity, zone) VALUES (?,?,?,?)', req.event.id, String(name).trim(), Number(capacity) || 10, zone);
  } catch { throw S.httpError(400, 'Nama meja sudah dipakai'); }
  return { ok: true };
}));
r.put('/admin/events/:id/tables/:tid', A.requireEventAccess, wrap(req => {
  const { name, capacity, zone } = req.body || {};
  run(`UPDATE seat_tables SET name = COALESCE(?, name), capacity = COALESCE(?, capacity), zone = COALESCE(?, zone)
       WHERE id = ? AND event_id = ?`, name ?? null, capacity != null ? Number(capacity) : null, zone ?? null,
    Number(req.params.tid), req.event.id);
  return { ok: true };
}));
r.delete('/admin/events/:id/tables/:tid', A.requireEventAccess, wrap(req => {
  run('DELETE FROM seat_tables WHERE id = ? AND event_id = ?', Number(req.params.tid), req.event.id);
  return { ok: true };
}));

// ---------- Hadiah / amplop ----------
r.get('/admin/events/:id/gifts', A.requireEventAccess, wrap(req => all(`
  SELECT gf.*, g.name AS guest_name, g.side AS guest_side, g.category AS guest_category, g.code AS guest_code
  FROM gifts gf LEFT JOIN guests g ON g.id = gf.guest_id WHERE gf.event_id = ?
  ORDER BY gf.status = 'klaim' DESC, gf.id DESC`, req.event.id)));

r.post('/admin/events/:id/gifts', A.requireEventAccess, wrap(req => {
  const b = req.body || {};
  const guest = b.guest_code ? S.guestByCode(req.event.id, b.guest_code) : null;
  run(`INSERT INTO gifts (event_id, guest_id, method, envelope_no, amount, account, sender_name, note, status)
       VALUES (?,?,?,?,?,?,?,?,?)`, req.event.id, guest ? guest.id : null,
    ['amplop', 'transfer', 'ewallet', 'kado'].includes(b.method) ? b.method : 'amplop',
    b.envelope_no || null, b.amount ? Number(b.amount) : null, b.account || '',
    b.sender_name || (guest ? guest.name : ''), b.note || '', 'diterima');
  return { ok: true };
}));
r.put('/admin/events/:id/gifts/:gid', A.requireEventAccess, wrap(req => {
  const b = req.body || {};
  run(`UPDATE gifts SET amount = COALESCE(?, amount), status = COALESCE(?, status), note = COALESCE(?, note)
       WHERE id = ? AND event_id = ?`, b.amount !== undefined && b.amount !== '' ? Number(b.amount) : null,
    ['klaim', 'diterima'].includes(b.status) ? b.status : null, b.note ?? null, Number(req.params.gid), req.event.id);
  return { ok: true };
}));
r.delete('/admin/events/:id/gifts/:gid', A.requireEventAccess, wrap(req => {
  run('DELETE FROM gifts WHERE id = ? AND event_id = ?', Number(req.params.gid), req.event.id);
  return { ok: true };
}));

// ---------- Ucapan ----------
r.get('/admin/events/:id/wishes', A.requireEventAccess, wrap(req =>
  all('SELECT * FROM wishes WHERE event_id = ? ORDER BY id DESC', req.event.id)));
r.put('/admin/events/:id/wishes/:wid', A.requireEventAccess, wrap(req => {
  run('UPDATE wishes SET hidden = ? WHERE id = ? AND event_id = ?', req.body.hidden ? 1 : 0, Number(req.params.wid), req.event.id);
  return { ok: true };
}));
r.delete('/admin/events/:id/wishes/:wid', A.requireEventAccess, wrap(req => {
  run('DELETE FROM wishes WHERE id = ? AND event_id = ?', Number(req.params.wid), req.event.id);
  return { ok: true };
}));

module.exports = r;
