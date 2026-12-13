// Merender undangan dari data JSON. Semua tema memakai file ini; tema hanya mengganti CSS.
(function () {
  const D = window.__INVITE__;
  const E = D.event, C = E.content || {}, ST = E.settings || {};
  let G = D.guest;
  const app = document.getElementById('app');

  // ---------- util ----------
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeUrl = u => /^(https?:)?\/\//i.test(String(u || '')) || String(u || '').startsWith('/') ? String(u) : '';
  const fmtDate = (d, opt) => { if (!d) return ''; const x = new Date(d + 'T00:00:00'); return isNaN(x) ? d : x.toLocaleDateString('id-ID', opt || { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); };
  const rupiah = n => 'Rp' + Number(n || 0).toLocaleString('id-ID');
  const CAT = { reguler: 'Tamu Undangan', vip: 'Tamu VIP', vvip: 'Tamu VVIP', keluarga: 'Keluarga' };
  const SIDE = { pria: 'Pihak Pria', wanita: 'Pihak Wanita', bersama: '' };
  const api = async (path, body) => {
    const r = await fetch(`/api/public/${E.slug}${path}`, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Gagal, coba lagi');
    return j;
  };
  function toast(t) {
    let el = document.querySelector('.toast');
    if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.appendChild(el); }
    el.textContent = t; el.classList.add('show');
    clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), 1800);
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); }
    catch { const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); }
    toast('Disalin: ' + text);
  }
  window.__copy = copy;

  const sessions = (C.sessions || []).filter(s => s.name || s.date);
  const first = sessions[0] || {};
  const names = C.display_names || (C.hosts || []).map(h => h.nickname || h.name).join(' & ') || E.title;
  const isWedding = E.type === 'wedding';

  function gcalLink(s) {
    if (!s.date) return '';
    const d = s.date.replace(/-/g, ''), t = x => (x || '00:00').replace(':', '') + '00';
    const q = new URLSearchParams({ action: 'TEMPLATE', text: `${s.name} — ${names}`, dates: `${d}T${t(s.start)}/${d}T${t(s.end || s.start)}`,
      ctz: 'Asia/Jakarta', location: [s.venue, s.address].filter(Boolean).join(', '), details: location.href });
    return 'https://calendar.google.com/calendar/render?' + q;
  }

  // ---------- bagian-bagian ----------
  function cover() {
    const cat = G && G.category !== 'reguler' ? `<div class="badge">${esc(CAT[G.category])}</div>` : '';
    return `<div class="cover" id="cover" ${C.cover_image ? `style="--cover-bg:linear-gradient(rgba(0,0,0,.35),rgba(0,0,0,.45)),url('${esc(safeUrl(C.cover_image))}') center/cover"` : ''}>
      <div class="cover-inner ${C.cover_image ? 'on-photo' : ''}">
        <div class="ornament top"></div>
        <div class="eyebrow">${esc(C.headline || 'Undangan')}</div>
        <h1 class="names">${esc(names)}</h1>
        <div class="date-line">${esc(fmtDate(first.date, { day: 'numeric', month: 'long', year: 'numeric' }))}</div>
        ${G ? `<div class="to-box"><small>Kepada Yth. Bapak/Ibu/Saudara/i</small><strong>${esc(G.name)}</strong>${cat}</div>` : ''}
        <button class="btn" id="open-btn">Buka Undangan</button>
        ${G ? '<div class="note">Mohon maaf apabila ada kesalahan penulisan nama/gelar</div>' : ''}
        <div class="ornament bottom"></div>
      </div></div>`;
  }

  function hero() {
    return `<section class="hero" id="beranda">
      <div class="ornament top"></div>
      <div class="eyebrow reveal">${esc(C.headline || '')}</div>
      <h2 class="names reveal">${esc(names)}</h2>
      <div class="date-big reveal">${esc(fmtDate(first.date))}</div>
      ${first.date ? `<div class="countdown reveal" id="countdown"></div>` : ''}
    </section>`;
  }

  function quote() {
    if (!C.quote) return '';
    return `<section class="quote alt"><p class="reveal">“${esc(C.quote)}”</p><cite class="reveal">${esc(C.quote_source)}</cite></section>`;
  }

  function hosts() {
    const list = (C.hosts || []).filter(h => h.name);
    if (!list.length) return '';
    const one = h => `<div class="host reveal">
        ${h.photo ? `<img class="photo" src="${esc(safeUrl(h.photo))}" alt="${esc(h.name)}" loading="lazy">` : `<div class="photo">${esc((h.nickname || h.name)[0])}</div>`}
        <div class="role">${esc(h.role)}</div><h3>${esc(h.name)}</h3><p>${esc(h.parents)}</p>
        ${h.instagram ? `<a href="https://instagram.com/${esc(h.instagram.replace('@', ''))}" target="_blank" rel="noopener">@${esc(h.instagram.replace('@', ''))}</a>` : ''}
      </div>`;
    const body = isWedding && list.length === 2 ? one(list[0]) + '<div class="amp reveal">&amp;</div>' + one(list[1]) : list.map(one).join('');
    return `<section id="profil">${C.opening ? `<p class="opening reveal">${esc(C.opening)}</p>` : ''}${body}</section>`;
  }

  function events() {
    if (!sessions.length) return '';
    return `<section class="alt" id="acara"><h2 class="sec-title reveal">Waktu &amp; Tempat</h2>
      <p class="sec-sub reveal">${G && G.session ? `Anda dijadwalkan hadir pada sesi <b>${esc(G.session)}</b>` : 'Kami nantikan kehadiran Anda'}</p>
      ${sessions.map((s, i) => `<div class="card session reveal">
        <h3>${esc(s.name)}</h3>
        <div class="when">${esc(fmtDate(s.date))}</div>
        <div>${esc(s.start || '')}${s.end ? ' – ' + esc(s.end) : ''} ${s.start ? 'WIB' : ''}</div>
        <div class="where"><b>${esc(s.venue)}</b><br>${esc(s.address)}</div>
        <div class="actions">
          ${s.maps ? `<a class="btn small" href="${esc(safeUrl(s.maps))}" target="_blank" rel="noopener">Buka Peta</a>` : ''}
          ${s.date ? `<a class="btn small ghost" href="${esc(gcalLink(s))}" target="_blank" rel="noopener">Google Calendar</a>
          <a class="btn small ghost" href="/i/${esc(E.slug)}/kalender.ics?s=${i}">Kalender HP</a>` : ''}
        </div></div>`).join('')}
      ${C.dress_code ? `<div class="card reveal"><h3 class="sec-title" style="font-size:22px">Dress code</h3><p style="margin:0">${esc(C.dress_code)}</p>
        ${(C.dress_colors || []).length ? `<div class="swatches">${C.dress_colors.map(c => `<i style="background:${esc(/^#[0-9a-f]{3,8}$/i.test(c) ? c : '#ccc')}"></i>`).join('')}</div>` : ''}</div>` : ''}
      ${C.livestream ? `<div class="card reveal"><p style="margin-top:0">Tidak bisa hadir? Saksikan siaran langsungnya.</p><a class="btn small" href="${esc(safeUrl(C.livestream))}" target="_blank" rel="noopener">Tonton Live</a></div>` : ''}
    </section>`;
  }

  function story() {
    const s = (C.story || []).filter(x => x.title || x.text);
    if (!s.length) return '';
    return `<section id="cerita"><h2 class="sec-title reveal">${isWedding ? 'Kisah Kami' : 'Cerita'}</h2><div class="timeline">
      ${s.map(x => `<div class="item reveal"><div class="year">${esc(x.year)}</div><h4>${esc(x.title)}</h4><p>${esc(x.text)}</p></div>`).join('')}</div></section>`;
  }

  function gallery() {
    const g = (C.gallery || []).map(safeUrl).filter(Boolean);
    if (!g.length) return '';
    return `<section class="alt" id="galeri"><h2 class="sec-title reveal">Galeri</h2><div class="gallery reveal">
      ${g.map(u => `<img src="${esc(u)}" alt="" loading="lazy">`).join('')}</div></section>`;
  }

  function rsvp() {
    const closed = !ST.rsvp_open || (ST.rsvp_deadline && new Date() > new Date(ST.rsvp_deadline + 'T23:59:59+07:00'));
    let body;
    if (!G) {
      body = ST.public_link_rsvp && !closed ? `<form id="register-form" class="card reveal">
          <label class="field"><span>Nama lengkap</span><input name="name" required minlength="2" autocomplete="name"></label>
          <label class="field"><span>No. WhatsApp (opsional)</span><input name="phone" inputmode="tel" autocomplete="tel"></label>
          <button class="btn block">Lanjut konfirmasi</button><div class="out"></div></form>`
        : `<div class="card reveal"><p style="margin:0">Untuk konfirmasi kehadiran, silakan buka link pribadi yang dikirimkan kepada Anda.</p></div>`;
    } else if (closed) {
      body = `<div class="card reveal"><p style="margin:0">Konfirmasi kehadiran sudah ditutup.${G.rsvp_status !== 'pending' ? ` Status Anda: <b>${esc(G.rsvp_status)}</b>.` : ''}</p></div>`;
    } else {
      const opts = Array.from({ length: G.pax_quota }, (_, i) => i + 1);
      const st = G.rsvp_status === 'pending' ? '' : G.rsvp_status;
      body = `<form id="rsvp-form" class="card reveal">
        <p style="margin-top:0">Undangan ini berlaku untuk <b>${G.pax_quota} orang</b>.</p>
        <div class="choice" role="radiogroup" aria-label="Status kehadiran">
          ${[['hadir', 'Hadir'], ['ragu', 'Masih ragu'], ['tidak', 'Tidak hadir']].map(([v, l]) =>
            `<label><input type="radio" name="status" value="${v}" ${st === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}
        </div>
        <label class="field pax-field"><span>Jumlah yang hadir</span><select name="pax">
          ${opts.map(n => `<option value="${n}" ${(G.rsvp_pax || G.pax_quota) === n ? 'selected' : ''}>${n} orang</option>`).join('')}</select></label>
        <label class="field pax-field"><span>Catatan makanan / alergi (opsional)</span><input name="dietary" value="${esc(G.dietary)}" placeholder="mis. vegetarian, alergi udang"></label>
        ${ST.show_wishes ? `<label class="field"><span>Ucapan &amp; doa (opsional)</span><textarea name="message" maxlength="600"></textarea></label>` : ''}
        <button class="btn block">${st ? 'Perbarui konfirmasi' : 'Kirim konfirmasi'}</button><div class="out"></div>
      </form>`;
    }
    return `<section id="rsvp"><h2 class="sec-title reveal">Konfirmasi Kehadiran</h2>
      <p class="sec-sub reveal">${ST.rsvp_deadline ? `Mohon konfirmasi paling lambat ${esc(fmtDate(ST.rsvp_deadline, { day: 'numeric', month: 'long', year: 'numeric' }))}.` : 'Mohon bantu kami menyiapkan tempat untuk Anda.'}</p>
      ${body}</section>`;
  }

  function pass() {
    if (!G) return '';
    const show = G.rsvp_status === 'hadir' || (ST.pass_before_rsvp && G.rsvp_status !== 'tidak');
    if (!show) return '';
    const pax = G.rsvp_status === 'hadir' ? G.rsvp_pax : G.pax_quota;
    return `<section class="alt" id="pass"><h2 class="sec-title reveal">Kartu Masuk</h2>
      <p class="sec-sub reveal">Tunjukkan QR ini kepada penerima tamu. QR yang sama dipakai untuk menukar souvenir.</p>
      <div class="pass reveal">
        <div class="pass-top"><small>${esc(CAT[G.category] || 'Tamu')}${SIDE[G.side] ? ' · ' + esc(SIDE[G.side]) : ''}</small><strong>${esc(G.name)}</strong></div>
        <div class="pass-qr"><img src="/qr/${esc(G.code)}.svg" alt="QR masuk ${esc(G.name)}" id="qr-img"><div class="pass-code">${esc(G.code)}</div>
          <button class="btn small ghost" id="qr-zoom" style="margin-top:10px">Perbesar QR</button></div>
        <div class="pass-grid">
          <div><small>Jumlah tamu</small><b>${pax} orang</b></div>
          <div><small>Meja</small><b>${esc(G.table || 'Bebas')}</b></div>
          <div><small>Sesi</small><b>${esc(G.session || first.name || '-')}</b></div>
          <div><small>Status</small><b>${G.checked_in ? 'Sudah hadir' : 'Belum check-in'}</b></div>
        </div>
        <div class="pass-note">Tip: ambil tangkapan layar kartu ini agar tetap bisa dibuka tanpa sinyal.</div>
      </div></section>`;
  }

  function gifts() {
    if (!ST.show_gifts) return '';
    let acc = (C.gift_accounts || []).filter(a => a.number || a.qr_image);
    if (G && G.side !== 'bersama') acc = acc.sort((a, b) => (b.side === G.side) - (a.side === G.side));
    if (!acc.length && !C.gift_address) return '';
    const sideName = s => s === 'pria' ? (C.hosts?.[0]?.nickname || 'Mempelai pria') : s === 'wanita' ? (C.hosts?.[1]?.nickname || 'Mempelai wanita') : '';
    return `<section id="hadiah"><h2 class="sec-title reveal">${isWedding ? 'Tanda Kasih' : 'Kado'}</h2>
      <p class="sec-sub reveal">${esc(C.gift_intro || '')}</p>
      ${acc.map(a => `<div class="card account reveal">
        ${sideName(a.side) ? `<div class="side-label">${esc(sideName(a.side))}</div>` : ''}
        <div class="row"><span class="bank">${esc(a.bank)}</span>${a.number ? `<button class="btn small ghost" data-copy="${esc(a.number)}">Salin</button>` : ''}</div>
        ${a.number ? `<div class="num">${esc(a.number)}</div>` : ''}
        <div class="holder">a.n. ${esc(a.holder)}</div>
        ${a.qr_image ? `<img class="qr" src="${esc(safeUrl(a.qr_image))}" alt="QRIS ${esc(a.bank)}" loading="lazy">` : ''}
      </div>`).join('')}
      ${C.gift_address ? `<div class="card reveal"><b>Kirim kado ke alamat</b><p style="color:var(--muted);margin:8px 0 12px">${esc(C.gift_address)}</p>
        <button class="btn small ghost" data-copy="${esc(C.gift_address)}">Salin alamat</button></div>` : ''}
      ${acc.length ? `<details class="card reveal" style="text-align:left"><summary style="cursor:pointer;font-weight:600">Sudah mengirim? Konfirmasi di sini</summary>
        <form id="gift-form" style="margin-top:14px">
          ${G ? '' : `<label class="field"><span>Nama pengirim</span><input name="sender_name" required></label>`}
          <label class="field"><span>Ke rekening</span><select name="account">${acc.map(a => `<option>${esc(a.bank)} ${esc(a.number)} a.n. ${esc(a.holder)}</option>`).join('')}</select></label>
          <label class="field"><span>Nominal (opsional)</span><input name="amount" inputmode="numeric" placeholder="mis. 500000"></label>
          <label class="field"><span>Pesan (opsional)</span><input name="note"></label>
          <button class="btn block">Kirim konfirmasi</button><div class="out"></div>
        </form></details>` : ''}
    </section>`;
  }

  function wishes() {
    if (!ST.show_wishes) return '';
    return `<section class="alt" id="ucapan"><h2 class="sec-title reveal">Ucapan &amp; Doa</h2>
      ${`<form id="wish-form" class="card reveal">
        ${G ? '' : `<label class="field"><span>Nama</span><input name="name" required></label>`}
        <label class="field"><span>Ucapan</span><textarea name="message" required maxlength="600"></textarea></label>
        <button class="btn block">Kirim ucapan</button><div class="out"></div></form>`}
      <div class="wishes reveal" id="wish-list"><p style="color:var(--muted)">Memuat…</p></div></section>`;
  }

  function faq() {
    const f = (C.faq || []).filter(x => x.q);
    if (!f.length) return '';
    return `<section id="info"><h2 class="sec-title reveal">Info Tambahan</h2>
      ${f.map(x => `<details class="faq reveal"><summary>${esc(x.q)}</summary><p>${esc(x.a)}</p></details>`).join('')}</section>`;
  }

  function closing() {
    return `<section class="closing alt"><div class="ornament top"></div>
      <p class="reveal">${esc(C.closing || '')}</p>
      ${C.signature ? `<p class="reveal" style="color:var(--muted);font-size:14px">${esc(C.signature)}</p>` : ''}
      <div class="sig reveal">${esc(names)}</div></section>
      <footer class="brand">${esc(ST.brand || '')}</footer>`;
  }

  // ---------- render ----------
  app.innerHTML = cover() + `<main class="page">${hero()}${quote()}${hosts()}${events()}${story()}${gallery()}${rsvp()}${pass()}${gifts()}${wishes()}${faq()}${closing()}</main>`
    + (C.music ? `<button class="music-btn" id="music-btn" aria-label="Putar/hentikan musik"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3v10.55A4 4 0 1 0 14 17V7h4V3h-6z"/></svg></button><audio id="music" src="${esc(safeUrl(C.music))}" loop preload="none"></audio>` : '');

  // Sampul & musik
  const coverEl = document.getElementById('cover');
  const audio = document.getElementById('music');
  const musicBtn = document.getElementById('music-btn');
  const skipCover = location.hash && location.hash !== '#';
  if (skipCover) coverEl.classList.add('open'); else document.body.classList.add('locked');
  document.getElementById('open-btn').onclick = () => {
    coverEl.classList.add('open'); document.body.classList.remove('locked');
    if (audio) audio.play().then(() => musicBtn.classList.add('playing')).catch(() => {});
  };
  if (musicBtn) musicBtn.onclick = () => {
    if (audio.paused) audio.play().then(() => musicBtn.classList.add('playing')).catch(() => {});
    else { audio.pause(); musicBtn.classList.remove('playing'); }
  };

  // Hitung mundur
  const cd = document.getElementById('countdown');
  if (cd) {
    const target = new Date(`${first.date}T${first.start || '00:00'}:00+07:00`).getTime();
    const tick = () => {
      let s = Math.max(0, Math.floor((target - Date.now()) / 1000));
      if (!s) { cd.innerHTML = '<div style="padding:10px 18px"><b style="font-size:18px">Hari ini!</b></div>'; return; }
      const d = Math.floor(s / 86400); s %= 86400;
      const h = Math.floor(s / 3600); s %= 3600;
      const m = Math.floor(s / 60);
      cd.innerHTML = [[d, 'Hari'], [h, 'Jam'], [m, 'Menit']].map(([v, l]) => `<div><b>${v}</b><small>${l}</small></div>`).join('');
    };
    tick(); setInterval(tick, 30000);
  }

  // Animasi muncul saat di-scroll
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .12 }) : null;
  document.querySelectorAll('.reveal').forEach(el => io ? io.observe(el) : el.classList.add('in'));

  // Salin nomor rekening
  document.addEventListener('click', e => { const b = e.target.closest('[data-copy]'); if (b) copy(b.dataset.copy); });

  // QR layar penuh (lebih mudah dipindai, layar dibuat terang)
  const zoom = document.getElementById('qr-zoom');
  if (zoom) zoom.onclick = () => {
    const d = document.createElement('div'); d.className = 'qr-full';
    d.innerHTML = `<div><img src="/qr/${esc(G.code)}.svg" alt=""><p style="font:600 22px ui-monospace,monospace;letter-spacing:.25em">${esc(G.code)}</p><p>${esc(G.name)}</p><p style="color:#888">Ketuk untuk menutup</p></div>`;
    d.onclick = () => d.remove(); document.body.appendChild(d);
  };

  const out = (form, text, err) => { const o = form.querySelector('.out'); o.innerHTML = text ? `<div class="msg ${err ? 'err' : ''}">${esc(text)}</div>` : ''; };
  const formData = f => Object.fromEntries(new FormData(f).entries());

  // RSVP
  const rf = document.getElementById('rsvp-form');
  if (rf) {
    const togglePax = () => { const v = (rf.querySelector('[name=status]:checked') || {}).value; rf.querySelectorAll('.pax-field').forEach(x => x.style.display = v === 'tidak' ? 'none' : ''); };
    rf.addEventListener('change', togglePax); togglePax();
    rf.onsubmit = async ev => {
      ev.preventDefault();
      const d = formData(rf);
      if (!d.status) return out(rf, 'Pilih status kehadiran dulu', true);
      rf.querySelector('button').disabled = true;
      try {
        const r = await api('/rsvp', { ...d, code: G.code });
        G = r.guest;
        sessionStorage.setItem('rsvp-done', '1');
        location.hash = G.rsvp_status === 'hadir' ? '#pass' : '#rsvp';
        location.reload();
      } catch (e) { out(rf, e.message, true); rf.querySelector('button').disabled = false; }
    };
  }
  if (sessionStorage.getItem('rsvp-done')) { sessionStorage.removeItem('rsvp-done'); setTimeout(() => toast('Terima kasih, konfirmasi Anda tersimpan'), 400); }

  const reg = document.getElementById('register-form');
  if (reg) reg.onsubmit = async ev => {
    ev.preventDefault();
    try { const r = await api('/register', formData(reg)); location.href = `/i/${E.slug}/${r.code}#rsvp`; }
    catch (e) { out(reg, e.message, true); }
  };

  const gf = document.getElementById('gift-form');
  if (gf) gf.onsubmit = async ev => {
    ev.preventDefault();
    try { await api('/gift', { ...formData(gf), code: G && G.code }); gf.reset(); out(gf, 'Terima kasih! Konfirmasi Anda sudah kami terima.'); }
    catch (e) { out(gf, e.message, true); }
  };

  // Ucapan
  const list = document.getElementById('wish-list');
  async function loadWishes() {
    if (!list) return;
    try {
      const w = await api('/wishes');
      list.innerHTML = w.length ? w.map(x => `<div class="wish"><b>${esc(x.name)}</b><p>${esc(x.message)}</p><time>${esc(x.created_at.slice(0, 16))}</time></div>`).join('')
        : '<p style="color:var(--muted)">Jadilah yang pertama memberi ucapan.</p>';
    } catch { list.innerHTML = ''; }
  }
  loadWishes();
  const wf = document.getElementById('wish-form');
  if (wf) wf.onsubmit = async ev => {
    ev.preventDefault();
    try { await api('/wishes', { ...formData(wf), code: G && G.code }); wf.reset(); out(wf, 'Terima kasih atas ucapannya!'); loadWishes(); }
    catch (e) { out(wf, e.message, true); }
  };

  if (skipCover) { const t = document.querySelector(location.hash); if (t) setTimeout(() => t.scrollIntoView(), 50); }
})();
