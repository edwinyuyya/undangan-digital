// Dashboard admin & klien — vanilla JS, tanpa build step.
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rp = n => n == null || n === '' ? '—' : 'Rp' + Number(n).toLocaleString('id-ID');
const num = n => Number(n || 0).toLocaleString('id-ID');
const pct = (a, b) => b ? Math.round((a / b) * 100) : 0;
const view = $('#view');

const L = {
  category: { reguler: 'Reguler', vip: 'VIP', vvip: 'VVIP', keluarga: 'Keluarga' },
  side: { bersama: 'Bersama', pria: 'Pihak pria', wanita: 'Pihak wanita' },
  rsvp: { pending: 'Belum jawab', hadir: 'Hadir', tidak: 'Tidak hadir', ragu: 'Ragu' },
  type: { wedding: 'Pernikahan', birthday: 'Ulang tahun', other: 'Acara lain' },
  method: { amplop: 'Amplop', transfer: 'Transfer', ewallet: 'E-wallet', kado: 'Kado' },
};
let ME = null, THEMES = [];

async function api(method, path, body) {
  const r = await fetch('/api' + path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && !path.startsWith('/auth')) { location.hash = '#/login'; throw new Error(j.error || 'Silakan login'); }
  if (!r.ok) throw new Error(j.error || 'Gagal');
  return j;
}
function toast(t, err) {
  let el = $('.toast');
  if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.appendChild(el); }
  el.textContent = t; el.className = 'toast show' + (err ? ' err' : '');
  clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), 2600);
}
async function copy(t) { try { await navigator.clipboard.writeText(t); toast('Disalin'); } catch { prompt('Salin teks ini:', t); } }
const formData = f => Object.fromEntries(new FormData(f).entries());

// Dialog serbaguna. onOk boleh melempar error agar dialog tetap terbuka.
function dialog(title, body, { ok = 'Simpan', onOk, extra = '' } = {}) {
  const d = $('#dlg');
  $('#dlg-title').textContent = title;
  $('#dlg-body').innerHTML = body;
  $('#dlg-foot').innerHTML = `${extra}<button class="btn" value="cancel" formnovalidate>Batal</button>${onOk ? `<button class="btn primary" value="ok">${esc(ok)}</button>` : ''}`;
  const form = $('#dlg-form');
  form.onsubmit = async ev => {
    if (!ev.submitter || ev.submitter.value !== 'ok') return;
    ev.preventDefault();
    try { await onOk(formData(form), form); d.close(); } catch (e) { toast(e.message, true); }
  };
  d.showModal();
  const first = $('input,select,textarea', $('#dlg-body')); if (first) first.focus();
  return d;
}

const field = (name, label, value = '', attrs = '') =>
  `<label class="field"><span>${esc(label)}</span><input name="${name}" value="${esc(value)}" ${attrs}></label>`;
const selectField = (name, label, opts, value) =>
  `<label class="field"><span>${esc(label)}</span><select name="${name}">${Object.entries(opts).map(([k, v]) => `<option value="${esc(k)}" ${String(k) === String(value) ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>`;

// ---------------- Router ----------------
async function route() {
  const h = location.hash.slice(1) || '/';
  const [path, qs] = h.split('?');
  const q = new URLSearchParams(qs || '');
  const parts = path.split('/').filter(Boolean);
  if (parts[0] === 'login') return renderLogin();
  if (!ME) {
    try { ME = await api('GET', '/admin/me'); THEMES = await api('GET', '/admin/themes'); }
    catch { return renderLogin(); }
    $('#who').textContent = ME.role === 'admin' ? 'Admin' : 'Klien';
    $('#logout').hidden = false;
  }
  try {
    if (parts[0] === 'e') return await renderEvent(Number(parts[1]), parts[2] || 'ringkasan', q);
    if (ME.role === 'client') { location.hash = `#/e/${ME.eventId}/ringkasan`; return; }
    return await renderEvents();
  } catch (e) { view.innerHTML = `<div class="panel empty">${esc(e.message)}</div>`; }
}
window.addEventListener('hashchange', route);
$('#logout').onclick = async () => { await api('POST', '/auth/logout'); ME = null; location.hash = '#/login'; $('#logout').hidden = true; $('#who').textContent = ''; };

// ---------------- Login ----------------
function renderLogin() {
  let mode = 'admin';
  const draw = () => {
    view.innerHTML = `<div class="login panel"><h1 style="margin-bottom:14px">Masuk</h1>
      <div class="seg"><button data-m="admin" class="${mode === 'admin' ? 'on' : ''}">Admin</button><button data-m="client" class="${mode === 'client' ? 'on' : ''}">Klien (pemilik acara)</button></div>
      <form id="lf">${mode === 'admin' ? field('password', 'Password admin', '', 'type="password" required autocomplete="current-password"')
        : field('slug', 'Kode acara', '', 'required placeholder="mis. raka-sinta"') + field('pin', 'PIN klien', '', 'required inputmode="numeric" type="password"')}
        <button class="btn primary" style="width:100%;justify-content:center">Masuk</button></form></div>`;
    $$('.seg button').forEach(b => b.onclick = () => { mode = b.dataset.m; draw(); });
    $('#lf').onsubmit = async ev => {
      ev.preventDefault();
      try { await api('POST', '/auth/login', { mode, ...formData(ev.target) }); ME = null; location.hash = '#/'; route(); }
      catch (e) { toast(e.message, true); }
    };
  };
  draw();
}

// ---------------- Daftar acara ----------------
async function renderEvents() {
  const evs = await api('GET', '/admin/events');
  view.innerHTML = `<div class="row" style="margin-bottom:18px"><h1 class="grow">Acara</h1>
      <button class="btn primary" id="new-ev">+ Acara baru</button></div>
    ${evs.length ? `<div class="grid g3">${evs.map(e => `<a class="panel ev-card" href="#/e/${e.id}/ringkasan">
        <div class="row"><span class="tag">${esc(L.type[e.type] || e.type)}</span><span class="tag">${esc(e.theme)}</span></div>
        <h2 style="margin-top:10px">${esc(e.title)}</h2>
        <div class="muted small">${esc(e.date || 'Tanggal belum diisi')} · /${esc(e.slug)}</div>
        <div class="meta"><span><b>${num(e.guests)}</b> tamu</span><span><b>${num(e.rsvp_yes)}</b> RSVP hadir</span><span><b>${num(e.checked_in)}</b> check-in</span></div>
      </a>`).join('')}</div>` : `<div class="panel empty">Belum ada acara. Buat acara pertama Anda.</div>`}`;
  $('#new-ev').onclick = () => dialog('Acara baru', `
      ${field('title', 'Judul acara (internal)', '', 'required placeholder="mis. Pernikahan Raka & Sinta"')}
      ${selectField('type', 'Jenis acara', L.type, 'wedding')}
      ${selectField('theme', 'Tema awal', Object.fromEntries([['', 'Otomatis sesuai jenis'], ...THEMES.map(t => [t, t])]), '')}
      ${field('slug', 'Kode link (opsional)', '', 'placeholder="raka-sinta"')}
      <p class="muted small">Isi undangan akan dibuat dari template sesuai jenis acara, lalu bisa diubah di tab Konten.</p>`,
    { ok: 'Buat', onOk: async d => { const e = await api('POST', '/admin/events', d); location.hash = `#/e/${e.id}/konten`; } });
}

// ---------------- Halaman acara ----------------
const TABS = [['ringkasan', 'Ringkasan'], ['tamu', 'Tamu'], ['meja', 'Meja'], ['hadiah', 'Hadiah'], ['ucapan', 'Ucapan'], ['konten', 'Konten'], ['pengaturan', 'Pengaturan']];
let EV = null;

async function renderEvent(id, tab, q) {
  EV = await api('GET', `/admin/events/${id}`);
  const base = location.origin;
  view.innerHTML = `
    <div class="row">${ME.role === 'admin' ? '<a href="#/" class="muted">← Semua acara</a>' : ''}</div>
    <div class="row" style="margin-top:8px"><div class="grow"><h1>${esc(EV.title)}</h1>
      <div class="muted small">${esc(L.type[EV.type])} · tema ${esc(EV.theme)} · ${base}/i/${esc(EV.slug)}</div></div>
      <a class="btn" href="/i/${esc(EV.slug)}" target="_blank">Lihat undangan</a>
      <a class="btn" href="/scan/${esc(EV.slug)}" target="_blank">Buka scanner</a></div>
    <nav class="tabs">${TABS.map(([k, l]) => `<a href="#/e/${id}/${k}" class="${k === tab ? 'on' : ''}">${l}</a>`).join('')}</nav>
    <div id="tab"></div>`;
  const el = $('#tab');
  const fn = { ringkasan: tabSummary, tamu: tabGuests, meja: tabTables, hadiah: tabGifts, ucapan: tabWishes, konten: tabContent, pengaturan: tabSettings }[tab];
  await (fn || tabSummary)(el, q);
}

// ---- Ringkasan ----
async function tabSummary(el) {
  const [s, act] = await Promise.all([api('GET', `/admin/events/${EV.id}/stats`), api('GET', `/admin/events/${EV.id}/activity`)]);
  const base = location.origin;
  const giftBy = {};
  s.gifts.forEach(g => {
    const k = g.side; giftBy[k] = giftBy[k] || { amplop: 0, transfer: 0, n: 0, klaim: 0, uncounted: 0 };
    if (g.status === 'klaim') giftBy[k].klaim += g.count;
    else { giftBy[k][g.method === 'amplop' ? 'amplop' : 'transfer'] += g.amount; giftBy[k].n += g.count; giftBy[k].uncounted += g.uncounted || 0; }
  });
  const totalGift = Object.values(giftBy).reduce((a, b) => a + b.amplop + b.transfer, 0);
  const breakdown = (rows, labels, title) => `<div class="panel"><h2>${title}</h2><div class="scroll"><table class="t">
    <tr><th>Kelompok</th><th class="num">Tamu</th><th class="num" title="Kuota orang">Kuota</th><th class="num" title="Undangan RSVP hadir">RSVP</th><th class="num" title="Perkiraan orang (dari RSVP)">Est. org</th><th class="num" title="Undangan sudah check-in">Check-in</th><th class="num" title="Orang sudah datang">Datang</th></tr>
    ${rows.map(r => `<tr><td>${esc((labels && labels[r.key]) || r.key || '(kosong)')}</td><td class="num">${num(r.guests)}</td><td class="num">${num(r.quota)}</td>
      <td class="num">${num(r.rsvp_yes)}</td><td class="num">${num(r.pax_expected)}</td><td class="num">${num(r.checked_in)}</td><td class="num">${num(r.pax_arrived)}</td></tr>`).join('')}
    </table></div></div>`;
  const linkBox = (label, url, note = '') => `<div class="field"><span>${label}</span><div class="linkbox"><code>${esc(url)}</code>
    <button class="btn sm" data-copy="${esc(url)}">Salin</button><a class="btn sm" href="${esc(url)}" target="_blank">Buka</a></div>${note ? `<div class="hint">${note}</div>` : ''}</div>`;
  const ACT = { checkin: 'check-in', souvenir: 'ambil souvenir', envelope: 'amplop', rsvp: 'RSVP', open: 'membuka undangan', reset: 'reset' };
  el.innerHTML = `
    <div class="kpis">
      <div class="kpi"><small>Total tamu</small><b>${num(s.guests)}</b><span>kuota ${num(s.quota)} orang</span></div>
      <div class="kpi"><small>Undangan dibuka</small><b>${num(s.opened)}</b><span>${num(s.sent)} ditandai terkirim</span><div class="bar"><i style="width:${pct(s.opened, s.guests)}%"></i></div></div>
      <div class="kpi"><small>RSVP hadir</small><b>${num(s.rsvp_yes)}</b><span>${num(s.pax_expected)} orang · ${num(s.rsvp_pending)} belum jawab</span><div class="bar"><i style="width:${pct(s.guests - s.rsvp_pending, s.guests)}%"></i></div></div>
      <div class="kpi"><small>Sudah datang</small><b>${num(s.checked_in)}</b><span>${num(s.pax_arrived)} orang</span><div class="bar"><i style="width:${pct(s.pax_arrived, s.pax_expected || s.quota)}%"></i></div></div>
      <div class="kpi"><small>Souvenir keluar</small><b>${num(s.souvenir_qty)}</b><span>${num(s.souvenir_given)} tamu</span></div>
      <div class="kpi"><small>Hadiah tercatat</small><b style="font-size:20px">${rp(totalGift)}</b><span>${num(s.wishes)} ucapan</span></div>
    </div>
    <div class="grid g2">
      <div class="panel"><h2>Link &amp; akses</h2>
        ${linkBox('Link umum undangan', `${base}/i/${EV.slug}`, 'Tanpa nama tamu. Untuk link personal, gunakan tombol WA/Salin di tab Tamu.')}
        ${linkBox('Scanner petugas (HP penerima tamu)', `${base}/scan/${EV.slug}`, `PIN petugas: <b class="mono">${esc(EV.staff_pin)}</b>`)}
        ${linkBox('Layar sambutan (TV / proyektor)', `${base}/layar/${EV.slug}`, 'Menampilkan nama tamu yang baru check-in beserta mejanya.')}
        ${ME.role === 'admin' ? `<div class="field"><span>Login klien</span><div class="muted">Kode acara <b class="mono">${esc(EV.slug)}</b> · PIN klien <b class="mono">${esc(EV.client_pin)}</b> di ${esc(base)}/admin</div></div>` : ''}
        <div class="row"><a class="btn" href="/admin/cetak?id=${EV.id}&jenis=qr" target="_blank">Cetak kartu QR tamu</a>
          <a class="btn" href="/admin/cetak?id=${EV.id}&jenis=amplop" target="_blank">Cetak stiker amplop</a>
          <a class="btn" href="/admin/cetak?id=${EV.id}&jenis=meja" target="_blank">Cetak daftar meja</a>
          <a class="btn" href="/admin/cetak?id=${EV.id}&jenis=panduan" target="_blank">Cetak panduan penerima tamu</a></div>
      </div>
      <div class="panel"><h2>Hadiah per pihak</h2>
        ${Object.keys(giftBy).length ? `<table class="t"><tr><th>Pihak</th><th class="num">Amplop</th><th class="num">Transfer</th><th class="num">Perlu cek</th></tr>
          ${Object.entries(giftBy).map(([k, v]) => `<tr><td>${esc(L.side[k] || k)}</td><td class="num">${rp(v.amplop)}${v.uncounted ? `<div class="small muted">${v.uncounted} belum dihitung</div>` : ''}</td><td class="num">${rp(v.transfer)}</td><td class="num">${v.klaim ? `<span class="tag warn">${v.klaim} klaim</span>` : '—'}</td></tr>`).join('')}</table>`
          : '<div class="empty">Belum ada hadiah tercatat.</div>'}
        <h2 style="margin-top:18px">Aktivitas terbaru</h2>
        <div class="feed">${act.length ? act.slice(0, 40).map(a => `<div><span class="muted mono small">${esc(a.created_at.slice(5, 16))}</span> · <b>${esc(a.guest_name || '-')}</b> ${esc(ACT[a.action] || a.action)} <span class="muted">${esc(a.detail)}</span></div>`).join('') : '<div class="muted">Belum ada aktivitas.</div>'}</div>
      </div>
    </div>
    <div class="grid g2" style="margin-top:16px">
      ${breakdown(s.by_category, L.category, 'Per kategori')}
      ${EV.type === 'wedding' ? breakdown(s.by_side, L.side, 'Per pihak') : ''}
      ${s.by_session.length > 1 ? breakdown(s.by_session, null, 'Per sesi') : ''}
    </div>`;
  $$('[data-copy]', el).forEach(b => b.onclick = () => copy(b.dataset.copy));
}

// ---- Tamu ----
const inviteLink = g => `${location.origin}/i/${EV.slug}/${g.code}`;
function waLink(g) {
  const msg = (EV.settings.wa_template || '{link}').replace(/{nama}/g, g.name).replace(/{link}/g, inviteLink(g))
    .replace(/{acara}/g, EV.content.display_names || EV.title).replace(/{kuota}/g, g.pax_quota);
  return `https://wa.me/${g.phone || ''}?text=${encodeURIComponent(msg)}`;
}

async function tabGuests(el, q) {
  const tables = await api('GET', `/admin/events/${EV.id}/tables`);
  const sessionNames = (EV.content.sessions || []).map(s => s.name).filter(Boolean);
  const f = { q: q.get('q') || '', category: q.get('category') || '', side: q.get('side') || '', status: q.get('status') || '', table: q.get('table') || '' };
  el.innerHTML = `
    <div class="panel"><div class="row">
      <input class="in grow" id="f-q" placeholder="Cari nama / no HP / kode" value="${esc(f.q)}" style="max-width:280px;min-width:200px">
      <select class="in" id="f-category" style="width:auto"><option value="">Semua kategori</option>${Object.entries(L.category).map(([k, v]) => `<option value="${k}" ${f.category === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
      ${EV.type === 'wedding' ? `<select class="in" id="f-side" style="width:auto"><option value="">Semua pihak</option>${Object.entries(L.side).map(([k, v]) => `<option value="${k}" ${f.side === k ? 'selected' : ''}>${v}</option>`).join('')}</select>` : ''}
      <select class="in" id="f-status" style="width:auto"><option value="">Semua status</option>
        ${[['belum_kirim', 'Belum dikirim'], ['pending', 'Belum RSVP'], ['hadir', 'RSVP hadir'], ['ragu', 'Ragu'], ['tidak', 'Tidak hadir'], ['checkin', 'Sudah check-in'], ['belum_datang', 'Belum datang']]
          .map(([k, v]) => `<option value="${k}" ${f.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
      <select class="in" id="f-table" style="width:auto"><option value="">Semua meja</option><option value="none" ${f.table === 'none' ? 'selected' : ''}>Belum dapat meja</option>
        ${tables.map(t => `<option value="${t.id}" ${f.table == t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>
      <div class="grow"></div>
      <button class="btn" id="imp">Impor CSV</button>
      <a class="btn" href="/api/admin/events/${EV.id}/export.csv">Ekspor</a>
      <button class="btn primary" id="add">+ Tamu</button>
    </div></div>
    <div class="panel" style="padding:0"><div class="scroll" id="glist"><div class="empty">Memuat…</div></div></div>`;

  const load = async () => {
    const params = new URLSearchParams(Object.fromEntries(Object.entries(f).filter(([, v]) => v)));
    history.replaceState(null, '', `#/e/${EV.id}/tamu${params.toString() ? '?' + params : ''}`);
    const list = await api('GET', `/admin/events/${EV.id}/guests?${params}`);
    const pax = list.reduce((a, g) => a + g.pax_quota, 0);
    $('#glist').innerHTML = list.length ? `<table class="t">
      <tr><th>Nama</th><th>Kategori</th>${EV.type === 'wedding' ? '<th class="hide-sm">Pihak</th>' : ''}<th class="num">Kuota</th><th>Meja</th><th class="hide-sm">Sesi</th><th>RSVP</th><th class="hide-sm">Dibuka</th><th>Datang</th><th></th></tr>
      ${list.map(g => `<tr data-id="${g.id}">
        <td><b>${esc(g.name)}</b><div class="small muted mono">${esc(g.code)}${g.phone ? ' · ' + esc(g.phone) : ''}</div></td>
        <td><span class="tag ${g.category}">${esc(L.category[g.category])}</span></td>
        ${EV.type === 'wedding' ? `<td class="hide-sm"><span class="tag ${g.side}">${esc(L.side[g.side])}</span></td>` : ''}
        <td class="num">${g.pax_quota}</td>
        <td>${esc(g.table_name || '—')}</td>
        <td class="hide-sm">${esc(g.session || '—')}</td>
        <td><span class="tag ${g.rsvp_status}">${esc(L.rsvp[g.rsvp_status])}${g.rsvp_status === 'hadir' ? ' · ' + g.rsvp_pax : ''}</span></td>
        <td class="hide-sm small">${g.opened_at ? `<span title="${esc(g.opened_at)}">${g.open_count}×</span>` : (g.sent_at ? '<span class="muted">terkirim</span>' : '<span class="muted">—</span>')}</td>
        <td class="small">${g.checkin_at ? `<span class="tag ok">${esc(g.checkin_at.slice(11, 16))} · ${g.checkin_pax} org</span>` : '—'}${g.souvenir_at ? '<div class="muted">souvenir ✓</div>' : ''}</td>
        <td><div class="row" style="flex-wrap:nowrap;gap:4px">
          <a class="btn sm wa" data-act="wa" href="${esc(waLink(g))}" target="_blank" rel="noopener">WA</a>
          <button class="btn sm" data-act="copy">Link</button>
          <button class="btn sm" data-act="edit">Ubah</button></div></td>
      </tr>`).join('')}</table>
      <div class="muted small" style="padding:10px 12px">${list.length} tamu · kuota ${pax} orang</div>`
      : '<div class="empty">Tidak ada tamu. Tambah satu per satu atau impor dari CSV/Excel.</div>';
    $$('#glist tr[data-id]').forEach(tr => {
      const g = list.find(x => x.id == tr.dataset.id);
      tr.querySelector('[data-act=wa]').onclick = () => api('POST', `/admin/events/${EV.id}/guests/${g.id}/sent`).catch(() => {});
      tr.querySelector('[data-act=copy]').onclick = () => copy(inviteLink(g));
      tr.querySelector('[data-act=edit]').onclick = () => guestDialog(g, tables, sessionNames, load);
    });
  };
  let t;
  $('#f-q').oninput = e => { f.q = e.target.value; clearTimeout(t); t = setTimeout(load, 250); };
  ['category', 'side', 'status', 'table'].forEach(k => { const s = $('#f-' + k); if (s) s.onchange = e => { f[k] = e.target.value; load(); }; });
  $('#add').onclick = () => guestDialog(null, tables, sessionNames, load);
  $('#imp').onclick = () => importDialog(load);
  load();
}

function guestDialog(g, tables, sessionNames, done) {
  const isNew = !g; g = g || { category: 'reguler', side: 'bersama', pax_quota: 2 };
  const tableOpts = { '': '— Belum ditentukan —', ...Object.fromEntries(tables.map(t => [t.id, `${t.name}${t.zone ? ' (' + t.zone + ')' : ''} · ${t.seats_needed}/${t.capacity}`])) };
  const status = isNew ? '' : `<div class="panel" style="background:#fafaf7;margin-top:6px">
      <div class="small muted">Kode <b class="mono">${esc(g.code)}</b> · RSVP: ${esc(L.rsvp[g.rsvp_status])}${g.rsvp_pax ? ` (${g.rsvp_pax} org)` : ''}${g.dietary ? ' · makanan: ' + esc(g.dietary) : ''}
      <br>Check-in: ${g.checkin_at ? esc(g.checkin_at) + ` (${g.checkin_pax} org)` : 'belum'} · Souvenir: ${g.souvenir_at ? esc(g.souvenir_at) : 'belum'}</div>
      <div class="row" style="margin-top:8px">
        <a class="btn sm" href="/i/${esc(EV.slug)}/${esc(g.code)}?preview=1" target="_blank">Pratinjau undangan</a>
        ${g.rsvp_status !== 'pending' ? '<button type="button" class="btn sm" data-reset="rsvp">Reset RSVP</button>' : ''}
        ${g.checkin_at ? '<button type="button" class="btn sm" data-reset="checkin">Batalkan check-in</button>' : ''}
        ${g.souvenir_at ? '<button type="button" class="btn sm" data-reset="souvenir">Batalkan souvenir</button>' : ''}
      </div></div>`;
  const d = dialog(isNew ? 'Tambah tamu' : 'Ubah tamu', `
    ${field('name', 'Nama (sesuai sapaan di undangan)', g.name, 'required placeholder="mis. Bpk. Ahmad & Keluarga"')}
    ${field('phone', 'No. WhatsApp', g.phone, 'inputmode="tel" placeholder="0812…"')}
    <div class="fgrid">
      ${selectField('category', 'Kategori', L.category, g.category)}
      ${EV.type === 'wedding' ? selectField('side', 'Tamu dari pihak', L.side, g.side) : '<input type="hidden" name="side" value="bersama">'}
      ${field('pax_quota', 'Jumlah orang diundang', g.pax_quota, 'type="number" min="1" max="50" required')}
      <label class="field"><span>Sesi</span><input name="session" value="${esc(g.session || '')}" list="sess-list" placeholder="opsional"></label>
    </div>
    <datalist id="sess-list">${sessionNames.map(s => `<option value="${esc(s)}">`).join('')}</datalist>
    ${selectField('table_id', 'Meja', tableOpts, g.table_id || '')}
    ${field('notes', 'Catatan internal', g.notes || '')}
    ${status}`,
  {
    extra: isNew ? '' : '<button type="button" class="btn danger" id="del-g" style="margin-right:auto">Hapus</button>',
    onOk: async data => {
      if (isNew) await api('POST', `/admin/events/${EV.id}/guests`, data);
      else await api('PUT', `/admin/events/${EV.id}/guests/${g.id}`, data);
      toast('Tersimpan'); done();
    },
  });
  const del = $('#del-g');
  if (del) del.onclick = async () => {
    if (!confirm(`Hapus tamu "${g.name}"? Link undangannya tidak akan berlaku lagi.`)) return;
    await api('DELETE', `/admin/events/${EV.id}/guests/${g.id}`); d.close(); toast('Dihapus'); done();
  };
  $$('[data-reset]', d).forEach(b => b.onclick = async () => {
    if (!confirm('Yakin? Tindakan ini akan dicatat.')) return;
    await api('POST', `/admin/events/${EV.id}/guests/${g.id}/reset`, { what: b.dataset.reset }); d.close(); toast('Direset'); done();
  });
}

function importDialog(done) {
  const sample = 'nama,hp,kategori,pihak,kuota,sesi,meja\nBpk. Ahmad & Keluarga,081234567890,vip,pria,4,Resepsi,Meja 1\nSdri. Rina,081298765432,reguler,wanita,2,Resepsi,';
  dialog('Impor tamu dari CSV', `
    <p class="muted small" style="margin-top:0">Dari Excel/Google Sheets: <b>File → Download → CSV</b>. Baris pertama berisi judul kolom:
      <span class="mono">nama, hp, kategori (reguler/vip/vvip/keluarga), pihak (pria/wanita), kuota, sesi, meja, catatan</span>. Hanya <b>nama</b> yang wajib. Meja yang belum ada akan dibuat otomatis.</p>
    <label class="field"><span>Pilih file .csv</span><input type="file" id="csv-file" accept=".csv,text/csv"></label>
    <label class="field"><span>…atau tempel isi CSV</span><textarea name="csv" id="csv-text" style="min-height:160px" placeholder="${esc(sample)}"></textarea></label>
    <button type="button" class="btn sm" id="csv-sample">Isi contoh</button>`,
  {
    ok: 'Impor', onOk: async d => {
      const r = await api('POST', `/admin/events/${EV.id}/import`, { csv: d.csv });
      toast(`${r.added} tamu ditambahkan${r.skipped.length ? `, ${r.skipped.length} baris dilewati` : ''}`); done();
    },
  });
  $('#csv-file').onchange = async e => { const f = e.target.files[0]; if (f) $('#csv-text').value = await f.text(); };
  $('#csv-sample').onclick = () => { $('#csv-text').value = sample; };
}

// ---- Meja ----
async function tabTables(el) {
  const tables = await api('GET', `/admin/events/${EV.id}/tables`);
  const cap = tables.reduce((a, t) => a + t.capacity, 0), need = tables.reduce((a, t) => a + t.seats_needed, 0);
  el.innerHTML = `
    <div class="panel"><h2>Tambah meja</h2>
      <form id="tf" class="row" style="align-items:flex-end">
        <label class="field" style="margin:0"><span>Nama / awalan</span><input name="name" value="Meja" required></label>
        <label class="field" style="margin:0;width:110px"><span>Jumlah meja</span><input name="count" type="number" min="1" max="200" value="1"></label>
        <label class="field" style="margin:0;width:110px"><span>Kursi / meja</span><input name="capacity" type="number" min="1" value="10"></label>
        <label class="field" style="margin:0"><span>Zona</span><input name="zone" placeholder="VIP / Keluarga / Umum"></label>
        <button class="btn primary">Tambah</button></form>
      <p class="muted small" style="margin-bottom:0">Jumlah lebih dari 1 akan dibuat berurutan, mis. "Meja 1 … Meja 20". Kursi terisi dihitung dari RSVP (hadir = jumlah konfirmasi, belum jawab = kuota).</p></div>
    <div class="kpis" style="margin-top:16px"><div class="kpi"><small>Meja</small><b>${tables.length}</b></div>
      <div class="kpi"><small>Kapasitas kursi</small><b>${num(cap)}</b></div><div class="kpi"><small>Kursi dibutuhkan</small><b>${num(need)}</b><span>${need > cap ? 'Kurang ' + num(need - cap) + ' kursi' : 'Cukup'}</span></div></div>
    <div class="grid g3">${tables.map(t => `<div class="panel" data-id="${t.id}">
      <div class="row"><h3 class="grow">${esc(t.name)}</h3>${t.zone ? `<span class="tag">${esc(t.zone)}</span>` : ''}</div>
      <div class="small muted" style="margin-top:6px">${t.guests} undangan · ${t.seats_needed}/${t.capacity} kursi · ${t.arrived} sudah datang</div>
      <div class="bar ${t.seats_needed > t.capacity ? 'over' : ''}"><i style="width:${Math.min(100, pct(t.seats_needed, t.capacity))}%"></i></div>
      <div class="row" style="margin-top:10px"><a class="btn sm" href="#/e/${EV.id}/tamu?table=${t.id}">Lihat tamu</a>
        <button class="btn sm" data-act="edit">Ubah</button><button class="btn sm danger" data-act="del">Hapus</button></div></div>`).join('')}</div>
    ${tables.length ? '' : '<div class="panel empty">Belum ada meja. Acara tanpa tempat duduk khusus boleh dilewati.</div>'}`;
  $('#tf').onsubmit = async ev => { ev.preventDefault(); await api('POST', `/admin/events/${EV.id}/tables`, formData(ev.target)); toast('Meja ditambahkan'); tabTables(el); };
  $$('[data-id]', el).forEach(p => {
    const t = tables.find(x => x.id == p.dataset.id);
    p.querySelector('[data-act=del]').onclick = async () => {
      if (!confirm(`Hapus ${t.name}? Tamu di meja ini menjadi "belum dapat meja".`)) return;
      await api('DELETE', `/admin/events/${EV.id}/tables/${t.id}`); tabTables(el);
    };
    p.querySelector('[data-act=edit]').onclick = () => dialog('Ubah meja', field('name', 'Nama', t.name, 'required') + field('capacity', 'Kursi', t.capacity, 'type="number" min="1"') + field('zone', 'Zona', t.zone),
      { onOk: async d => { await api('PUT', `/admin/events/${EV.id}/tables/${t.id}`, d); tabTables(el); } });
  });
}

// ---- Hadiah ----
async function tabGifts(el) {
  const list = await api('GET', `/admin/events/${EV.id}/gifts`);
  const sum = (fn) => list.filter(fn).reduce((a, g) => a + (g.amount || 0), 0);
  const ok = g => g.status === 'diterima';
  el.innerHTML = `
    <div class="kpis">
      <div class="kpi"><small>Amplop (tunai)</small><b style="font-size:20px">${rp(sum(g => ok(g) && g.method === 'amplop'))}</b><span>${list.filter(g => g.method === 'amplop').length} amplop · ${list.filter(g => g.method === 'amplop' && g.amount == null).length} belum dihitung</span></div>
      <div class="kpi"><small>Transfer / e-wallet</small><b style="font-size:20px">${rp(sum(g => ok(g) && g.method !== 'amplop' && g.method !== 'kado'))}</b><span>sudah diverifikasi</span></div>
      ${EV.type === 'wedding' ? `<div class="kpi"><small>Pihak pria</small><b style="font-size:20px">${rp(sum(g => ok(g) && g.guest_side === 'pria'))}</b></div>
      <div class="kpi"><small>Pihak wanita</small><b style="font-size:20px">${rp(sum(g => ok(g) && g.guest_side === 'wanita'))}</b></div>` : ''}
      <div class="kpi"><small>Klaim transfer perlu dicek</small><b>${list.filter(g => g.status === 'klaim').length}</b><span>cocokkan dengan mutasi rekening</span></div>
    </div>
    <div class="panel"><div class="row" style="margin-bottom:10px"><h2 class="grow" style="margin:0">Catatan hadiah</h2><button class="btn primary" id="add-gift">+ Catat manual</button></div>
    <div class="scroll">${list.length ? `<table class="t"><tr><th>Waktu</th><th>Jenis</th><th>No. amplop</th><th>Dari</th><th class="num">Nominal</th><th>Status</th><th>Catatan</th><th></th></tr>
      ${list.map(g => `<tr data-id="${g.id}"><td class="small muted">${esc(g.created_at.slice(5, 16))}</td><td>${esc(L.method[g.method])}</td>
        <td class="mono">${esc(g.envelope_no || '—')}</td>
        <td>${esc(g.guest_name || g.sender_name || '—')}${g.guest_side && g.guest_side !== 'bersama' ? ` <span class="tag ${g.guest_side}">${esc(L.side[g.guest_side])}</span>` : ''}${g.account ? `<div class="small muted">${esc(g.account)}</div>` : ''}</td>
        <td class="num"><input class="in" data-amount style="width:130px;text-align:right" inputmode="numeric" value="${g.amount ?? ''}" placeholder="isi nominal"></td>
        <td>${g.status === 'klaim' ? '<button class="btn sm" data-verify>Verifikasi</button>' : '<span class="tag ok">Diterima</span>'}</td>
        <td class="small">${esc(g.note)}</td><td><button class="btn sm danger" data-del>Hapus</button></td></tr>`).join('')}</table>`
      : '<div class="empty">Belum ada catatan. Amplop tercatat otomatis dari scanner; transfer masuk dari konfirmasi tamu.</div>'}</div></div>`;
  $$('tr[data-id]', el).forEach(tr => {
    const id = tr.dataset.id;
    tr.querySelector('[data-amount]').onchange = async e => { await api('PUT', `/admin/events/${EV.id}/gifts/${id}`, { amount: e.target.value.replace(/\D/g, '') }); toast('Nominal disimpan'); };
    const v = tr.querySelector('[data-verify]'); if (v) v.onclick = async () => { await api('PUT', `/admin/events/${EV.id}/gifts/${id}`, { status: 'diterima' }); tabGifts(el); };
    tr.querySelector('[data-del]').onclick = async () => { if (confirm('Hapus catatan ini?')) { await api('DELETE', `/admin/events/${EV.id}/gifts/${id}`); tabGifts(el); } };
  });
  $('#add-gift').onclick = () => dialog('Catat hadiah', `
    ${selectField('method', 'Jenis', L.method, 'transfer')}
    ${field('guest_code', 'Kode tamu (opsional)', '', 'placeholder="mis. K7M2QX"')}
    ${field('sender_name', 'Nama pengirim (bila bukan tamu terdaftar)', '')}
    ${field('amount', 'Nominal', '', 'inputmode="numeric"')}
    ${field('envelope_no', 'No. amplop (opsional)', '', 'placeholder="AMP-0001"')}
    ${field('note', 'Catatan', '')}`, { onOk: async d => { await api('POST', `/admin/events/${EV.id}/gifts`, d); tabGifts(el); } });
}

// ---- Ucapan ----
async function tabWishes(el) {
  const list = await api('GET', `/admin/events/${EV.id}/wishes`);
  el.innerHTML = `<div class="panel">${list.length ? list.map(w => `<div class="row" data-id="${w.id}" style="border-bottom:1px solid var(--line);padding:10px 0;align-items:flex-start;${w.hidden ? 'opacity:.5' : ''}">
      <div class="grow"><b>${esc(w.name)}</b> <span class="small muted">${esc(w.created_at)}</span><div style="white-space:pre-line">${esc(w.message)}</div></div>
      <button class="btn sm" data-hide>${w.hidden ? 'Tampilkan' : 'Sembunyikan'}</button><button class="btn sm danger" data-del>Hapus</button></div>`).join('')
    : '<div class="empty">Belum ada ucapan.</div>'}</div>`;
  $$('[data-id]', el).forEach(r => {
    const w = list.find(x => x.id == r.dataset.id);
    r.querySelector('[data-hide]').onclick = async () => { await api('PUT', `/admin/events/${EV.id}/wishes/${w.id}`, { hidden: !w.hidden }); tabWishes(el); };
    r.querySelector('[data-del]').onclick = async () => { if (confirm('Hapus ucapan ini?')) { await api('DELETE', `/admin/events/${EV.id}/wishes/${w.id}`); tabWishes(el); } };
  });
}

// ---- Konten (editor berbasis skema) ----
const SCHEMA = [
  { title: 'Sampul & pembuka', fields: [
    { k: 'headline', l: 'Judul kecil', ph: 'Undangan Pernikahan / Ulang Tahun ke-5' },
    { k: 'display_names', l: 'Nama yang tampil besar', ph: 'Raka & Sinta' },
    { k: 'cover_image', l: 'URL foto sampul', hint: 'Unggah foto ke penyimpanan (mis. Cloudinary/Google Drive publik) lalu tempel link-nya. Kosongkan untuk latar polos sesuai tema.' },
    { k: 'opening', l: 'Kalimat pembuka', t: 'textarea' },
    { k: 'quote', l: 'Kutipan / ayat', t: 'textarea' }, { k: 'quote_source', l: 'Sumber kutipan' },
    { k: 'music', l: 'URL musik latar (.mp3)' }] },
  { title: 'Tuan rumah / mempelai', list: 'hosts', add: 'Tambah orang', item: [
    { k: 'role', l: 'Peran', ph: 'Mempelai Pria' }, { k: 'name', l: 'Nama lengkap' }, { k: 'nickname', l: 'Nama panggilan' },
    { k: 'parents', l: 'Keterangan / orang tua', ph: 'Putra pertama Bpk. … & Ibu …' }, { k: 'photo', l: 'URL foto' }, { k: 'instagram', l: 'Instagram' }] },
  { title: 'Rangkaian acara', list: 'sessions', add: 'Tambah sesi', item: [
    { k: 'name', l: 'Nama sesi', ph: 'Akad / Resepsi / Pesta' }, { k: 'date', l: 'Tanggal', type: 'date' },
    { k: 'start', l: 'Mulai', type: 'time' }, { k: 'end', l: 'Selesai', type: 'time' },
    { k: 'venue', l: 'Nama tempat' }, { k: 'address', l: 'Alamat' }, { k: 'maps', l: 'Link Google Maps' }] },
  { title: 'Dress code & siaran langsung', fields: [
    { k: 'dress_code', l: 'Dress code', ph: 'Batik / nuansa sage & krem' },
    { k: 'dress_colors', l: 'Warna (kode hex, pisahkan koma)', t: 'csv', ph: '#a3b18a, #f2e8cf' },
    { k: 'livestream', l: 'Link live streaming', ph: 'https://youtube.com/…' }] },
  { title: 'Kisah / cerita', list: 'story', add: 'Tambah cerita', item: [
    { k: 'year', l: 'Tahun' }, { k: 'title', l: 'Judul' }, { k: 'text', l: 'Cerita', t: 'textarea' }] },
  { title: 'Galeri', fields: [{ k: 'gallery', l: 'URL foto (satu per baris)', t: 'lines' }] },
  { title: 'Hadiah / amplop digital', fields: [{ k: 'gift_intro', l: 'Kalimat pengantar', t: 'textarea' }],
    list: 'gift_accounts', add: 'Tambah rekening / e-wallet', item: [
      { k: 'side', l: 'Milik', t: 'select', opts: { bersama: 'Bersama', pria: 'Pihak pria', wanita: 'Pihak wanita' } },
      { k: 'bank', l: 'Bank / e-wallet', ph: 'BCA / GoPay / DANA' }, { k: 'number', l: 'No. rekening / HP' },
      { k: 'holder', l: 'Atas nama' }, { k: 'qr_image', l: 'URL gambar QRIS (opsional)' }],
    after: [{ k: 'gift_address', l: 'Alamat kirim kado fisik', t: 'textarea' }] },
  { title: 'Info tambahan (FAQ)', list: 'faq', add: 'Tambah pertanyaan', item: [{ k: 'q', l: 'Pertanyaan' }, { k: 'a', l: 'Jawaban', t: 'textarea' }] },
  { title: 'Penutup', fields: [{ k: 'closing', l: 'Kalimat penutup', t: 'textarea' }, { k: 'signature', l: 'Tanda tangan', ph: 'Kami yang berbahagia, …' }] },
];

function inputFor(f, value, path) {
  const v = f.t === 'csv' ? (value || []).join(', ') : f.t === 'lines' ? (value || []).join('\n') : (value ?? '');
  const attrs = `data-path="${path}" data-t="${f.t || ''}" placeholder="${esc(f.ph || '')}"`;
  let input;
  if (f.t === 'textarea' || f.t === 'lines') input = `<textarea ${attrs}>${esc(v)}</textarea>`;
  else if (f.t === 'select') input = `<select ${attrs}>${Object.entries(f.opts).map(([k, l]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  else input = `<input type="${f.type || 'text'}" value="${esc(v)}" ${attrs}>`;
  return `<label class="field"><span>${esc(f.l)}</span>${input}${f.hint ? `<div class="hint">${esc(f.hint)}</div>` : ''}</label>`;
}

async function tabContent(el) {
  let draft = JSON.parse(JSON.stringify(EV.content));
  let theme = EV.theme;
  const draw = () => {
    el.innerHTML = `<div class="grid" style="grid-template-columns:minmax(0,1fr) 300px;align-items:start" id="cgrid">
      <div id="editor">${SCHEMA.map((sec, si) => `<div class="panel"><h2>${sec.title}</h2>
        ${(sec.fields || []).map(f => inputFor(f, draft[f.k], f.k)).join('')}
        ${sec.list ? `<div class="repeater">${(draft[sec.list] || []).map((it, i) => `<div class="item">
            <button type="button" class="btn sm danger rm" data-rm="${sec.list}.${i}">Hapus</button>
            <div class="fgrid">${sec.item.map(f => inputFor(f, it[f.k], `${sec.list}.${i}.${f.k}`)).join('')}</div></div>`).join('')}
          <button type="button" class="btn sm" data-add="${si}">+ ${sec.add}</button></div>` : ''}
        ${(sec.after || []).map(f => inputFor(f, draft[f.k], f.k)).join('')}
      </div>`).join('')}</div>
      <div class="panel" style="position:sticky;top:70px">
        <h2>Tema</h2>
        <div class="grid" style="gap:8px">${THEMES.map(t => `<label class="check"><input type="radio" name="theme" value="${t}" ${t === theme ? 'checked' : ''}><span><b>${t}</b></span></label>`).join('')}</div>
        <a class="btn" style="margin:6px 0 14px" target="_blank" id="pv" href="/i/${esc(EV.slug)}?theme=${esc(theme)}">Pratinjau tema</a>
        <p class="small muted">Simpan dulu agar perubahan isi terlihat di pratinjau. Tema baru = tambah file CSS di <span class="mono">public/themes/</span>.</p>
        <button class="btn primary" id="save" style="width:100%;justify-content:center">Simpan konten</button>
        <details style="margin-top:14px"><summary class="small muted" style="cursor:pointer">Edit JSON (lanjutan)</summary>
          <textarea id="raw" class="in mono" style="min-height:240px;font-size:11px;margin-top:8px">${esc(JSON.stringify(draft, null, 2))}</textarea>
          <button class="btn sm" id="apply-raw" style="margin-top:6px">Terapkan JSON</button></details>
      </div></div>`;
    if (innerWidth < 900) $('#cgrid').style.gridTemplateColumns = '1fr';
  };
  const setPath = (path, val) => {
    const keys = path.split('.'); let o = draft;
    keys.slice(0, -1).forEach(k => { o = o[k]; });
    o[keys.at(-1)] = val;
  };
  draw();
  el.oninput = el.onchange = e => {
    const t = e.target;
    if (t.name === 'theme') { theme = t.value; $('#pv').href = `/i/${EV.slug}?theme=${theme}`; return; }
    if (!t.dataset.path) return;
    let v = t.value;
    if (t.dataset.t === 'csv') v = v.split(',').map(s => s.trim()).filter(Boolean);
    if (t.dataset.t === 'lines') v = v.split('\n').map(s => s.trim()).filter(Boolean);
    setPath(t.dataset.path, v);
  };
  el.onclick = async e => {
    const add = e.target.dataset.add, rm = e.target.dataset.rm;
    if (add != null) { const sec = SCHEMA[add]; draft[sec.list] = draft[sec.list] || []; draft[sec.list].push(Object.fromEntries(sec.item.map(f => [f.k, f.t === 'select' ? Object.keys(f.opts)[0] : '']))); draw(); }
    else if (rm) { const [k, i] = rm.split('.'); draft[k].splice(Number(i), 1); draw(); }
    else if (e.target.id === 'apply-raw') { try { draft = JSON.parse($('#raw').value); draw(); toast('JSON diterapkan, klik Simpan'); } catch { toast('JSON tidak valid', true); } }
    else if (e.target.id === 'save') {
      EV = await api('PUT', `/admin/events/${EV.id}`, { content: draft, theme });
      toast('Konten tersimpan');
    }
  };
}

// ---- Pengaturan ----
async function tabSettings(el) {
  const s = EV.settings, admin = ME.role === 'admin';
  const chk = (k, label, hint = '') => `<label class="check"><input type="checkbox" name="${k}" ${s[k] ? 'checked' : ''}><span>${label}${hint ? `<div class="small muted">${hint}</div>` : ''}</span></label>`;
  el.innerHTML = `<form id="sf"><div class="grid g2">
    <div class="panel"><h2>Acara</h2>
      ${field('title', 'Judul acara', EV.title, 'required')}
      ${selectField('type', 'Jenis', L.type, EV.type)}
      ${admin ? field('slug', 'Kode link', EV.slug, 'required') + '<div class="hint small muted" style="margin:-8px 0 12px">Mengubah kode link membuat link lama tidak berlaku.</div>' : ''}
      <div class="fgrid">${field('staff_pin', 'PIN petugas scanner', EV.staff_pin, 'pattern="\\d{4,8}" inputmode="numeric"')}
      ${admin ? field('client_pin', 'PIN klien', EV.client_pin, 'pattern="\\d{4,8}" inputmode="numeric"') : ''}</div>
      ${field('brand', 'Teks kaki undangan', s.brand)}
    </div>
    <div class="panel"><h2>RSVP &amp; tampilan</h2>
      ${chk('rsvp_open', 'RSVP dibuka')}
      ${field('rsvp_deadline', 'Batas RSVP', s.rsvp_deadline, 'type="date"')}
      ${chk('pass_before_rsvp', 'Tampilkan QR masuk sebelum tamu RSVP', 'Berguna bila banyak tamu tidak sempat RSVP.')}
      ${chk('show_table', 'Tampilkan nomor meja ke tamu')}
      ${chk('show_gifts', 'Tampilkan bagian hadiah / rekening')}
      ${chk('show_wishes', 'Tampilkan buku ucapan')}
      ${chk('souvenir_requires_checkin', 'Souvenir hanya untuk tamu yang sudah check-in')}
      ${chk('public_link_rsvp', 'Link umum boleh daftar sendiri', 'Untuk acara terbuka. Tamu mengisi nama lalu mendapat QR sendiri.')}
    </div>
    <div class="panel"><h2>Pesan WhatsApp</h2>
      <label class="field"><span>Template pesan</span><textarea name="wa_template" style="min-height:220px">${esc(s.wa_template)}</textarea>
      <div class="hint">Variabel: {nama}, {link}, {acara}, {kuota}. *tebal* dan _miring_ mengikuti format WhatsApp.</div></label>
    </div>
    <div class="panel"><h2>Lainnya</h2>
      ${admin ? `<p class="small muted">Duplikat acara ini sebagai titik awal klien baru (konten, tema, pengaturan, dan meja ikut tersalin; tamu tidak).</p>
        <button type="button" class="btn" id="dup">Duplikat sebagai acara baru</button>
        <hr style="border:0;border-top:1px solid var(--line);margin:18px 0">
        <button type="button" class="btn danger" id="del-ev">Hapus acara ini</button>` : '<p class="muted">Hubungi admin untuk mengubah kode link atau menghapus acara.</p>'}
    </div></div>
    <div class="row end" style="margin-top:16px"><button class="btn primary">Simpan pengaturan</button></div></form>`;
  $('#sf').onsubmit = async ev => {
    ev.preventDefault();
    const d = formData(ev.target);
    const settings = { rsvp_deadline: d.rsvp_deadline, brand: d.brand, wa_template: d.wa_template };
    ['rsvp_open', 'pass_before_rsvp', 'show_table', 'show_gifts', 'show_wishes', 'souvenir_requires_checkin', 'public_link_rsvp'].forEach(k => settings[k] = !!d[k]);
    try {
      EV = await api('PUT', `/admin/events/${EV.id}`, { title: d.title, type: d.type, slug: d.slug, staff_pin: d.staff_pin, client_pin: d.client_pin, settings });
      toast('Pengaturan tersimpan');
    } catch (e) { toast(e.message, true); }
  };
  if (admin) {
    $('#dup').onclick = () => dialog('Duplikat acara', field('title', 'Judul acara baru', '', 'required') + field('slug', 'Kode link baru (opsional)', ''),
      { ok: 'Duplikat', onOk: async d => { const e = await api('POST', `/admin/events/${EV.id}/duplicate`, d); location.hash = `#/e/${e.id}/konten`; } });
    $('#del-ev').onclick = async () => {
      if (prompt(`Ketik "${EV.slug}" untuk menghapus acara beserta semua tamu, hadiah, dan ucapannya.`) !== EV.slug) return;
      await api('DELETE', `/admin/events/${EV.id}`); location.hash = '#/';
    };
  }
}

route();
