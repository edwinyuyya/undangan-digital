// Scanner petugas: satu layar untuk 3 meja kerja — Penerima tamu, Amplop, Souvenir.
(function () {
  const slug = location.pathname.split('/').filter(Boolean)[1];
  const app = document.getElementById('app');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rp = n => n == null ? '—' : 'Rp' + Number(n).toLocaleString('id-ID');
  const CAT = { reguler: 'Reguler', vip: 'VIP', vvip: 'VVIP', keluarga: 'Keluarga' };
  const SIDE = { pria: 'Pihak pria', wanita: 'Pihak wanita', bersama: '' };
  const RSVP = { pending: 'Belum RSVP', hadir: 'RSVP hadir', tidak: 'RSVP tidak hadir', ragu: 'RSVP ragu' };
  const MODES = { checkin: 'Penerima Tamu', amplop: 'Amplop', souvenir: 'Souvenir' };

  let info = null;
  let mode = localStorage.getItem('scan-mode-' + slug) || 'checkin';
  let linkGuest = null;      // tamu yang baru check-in -> stiker amplop berikutnya ditautkan ke dia
  let stream = null, scanning = false, lastText = '', lastAt = 0;

  async function api(method, path, body) {
    const r = await fetch(`/api/staff/${slug}${path}`, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 && j.need_pin) { stopCam(); renderLogin(); throw new Error('PIN diperlukan'); }
    if (!r.ok) { const e = new Error(j.error || 'Gagal'); e.status = r.status; throw e; }
    return j;
  }

  // Bunyi & getar sebagai umpan balik di lokasi yang ramai.
  let actx;
  function beep(kind) {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const o = actx.createOscillator(), g = actx.createGain();
      o.frequency.value = kind === 'ok' ? 880 : kind === 'warn' ? 520 : 220;
      g.gain.value = .15; o.connect(g); g.connect(actx.destination); o.start(); o.stop(actx.currentTime + (kind === 'ok' ? .12 : .35));
    } catch {}
    if (navigator.vibrate) navigator.vibrate(kind === 'ok' ? 60 : [120, 80, 120]);
  }

  function renderLogin(err) {
    app.innerHTML = `<form class="login" id="lf"><h2 style="margin:0">Scanner Petugas</h2><p class="muted">Masukkan PIN petugas dari pemilik acara.</p>
      <input name="pin" inputmode="numeric" type="password" autocomplete="one-time-code" maxlength="8" required autofocus>
      <button class="btn big">Masuk</button>${err ? `<p style="color:var(--bad)">${esc(err)}</p>` : ''}</form>`;
    document.getElementById('lf').onsubmit = async e => {
      e.preventDefault();
      const r = await fetch(`/api/staff/${slug}/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: e.target.pin.value }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return renderLogin(j.error || 'PIN salah');
      start();
    };
  }

  function shell() {
    app.innerHTML = `
      <div class="top"><b>${esc(info.names)}</b><small id="clock"></small></div>
      <div class="modes">${Object.entries(MODES).map(([k, v]) => `<button data-mode="${k}" class="${k === mode ? 'on' : ''}">${v}</button>`).join('')}</div>
      <div class="cam" id="cam"><video id="video" playsinline muted></video><div class="frame"></div><div class="hint" id="cam-hint"></div>
        <div class="off" id="cam-off"><div><p>Kamera belum aktif</p><button class="btn" id="cam-on">Aktifkan kamera</button></div></div></div>
      <form class="manual" id="manual"><input id="mq" placeholder="Ketik kode / nama tamu / no. amplop" autocomplete="off"><button class="btn">Cari</button></form>
      <div id="result"></div>
      <div class="stats" id="stats"></div>`;
    document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => {
      mode = b.dataset.mode; localStorage.setItem('scan-mode-' + slug, mode); linkGuest = null;
      document.querySelectorAll('[data-mode]').forEach(x => x.classList.toggle('on', x === b));
      setHint(); showIdle();
    });
    document.getElementById('cam-on').onclick = startCam;
    document.getElementById('manual').onsubmit = e => { e.preventDefault(); manual(document.getElementById('mq').value.trim()); };
    setHint(); showIdle(); loadStats();
    setInterval(loadStats, 15000);
    setInterval(() => { document.getElementById('clock').textContent = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }); }, 1000);
    startCam();
  }

  function setHint() {
    const h = { checkin: 'Arahkan ke QR tamu', amplop: 'Scan stiker amplop atau QR tamu', souvenir: 'Scan QR tamu untuk souvenir' }[mode];
    document.getElementById('cam-hint').textContent = linkGuest ? `Scan stiker amplop untuk ${linkGuest.name}` : h;
  }

  function showIdle() {
    const r = document.getElementById('result');
    if (mode === 'checkin') r.innerHTML = `<div class="panel"><div class="muted" style="margin-bottom:10px">Tamu tanpa QR? Cari namanya di kolom atas, atau catat sebagai tamu tambahan.</div>
      <button class="btn ghost" id="walkin" style="width:100%">+ Tamu tanpa undangan (walk-in)</button></div>`;
    else if (mode === 'amplop') r.innerHTML = `<div class="panel muted">Alur: tempel stiker bernomor di amplop → scan stiker → scan QR tamu (atau cari nama) → isi nominal saat amplop dihitung.</div>`;
    else r.innerHTML = `<div class="panel muted">${info.souvenir_requires_checkin ? 'Souvenir hanya untuk tamu yang sudah check-in.' : 'Scan QR tamu untuk mencatat souvenir.'}</div>`;
    const w = document.getElementById('walkin');
    if (w) w.onclick = walkinForm;
  }

  // ---------- kamera ----------
  async function startCam() {
    if (stream) return;
    const off = document.getElementById('cam-off');
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false });
      const v = document.getElementById('video');
      v.srcObject = stream; await v.play();
      off.style.display = 'none'; scanning = true; loop();
    } catch (e) {
      off.innerHTML = `<div><p>Kamera tidak bisa dibuka.<br><small>${location.protocol !== 'https:' && location.hostname !== 'localhost' ? 'Scanner butuh HTTPS.' : 'Izinkan akses kamera di browser.'} Gunakan kolom ketik di bawah sebagai cadangan.</small></p><button class="btn" id="cam-on">Coba lagi</button></div>`;
      document.getElementById('cam-on').onclick = startCam; stream = null;
    }
  }
  function stopCam() { scanning = false; if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; }

  const detector = 'BarcodeDetector' in window ? new window.BarcodeDetector({ formats: ['qr_code'] }) : null;
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
  async function loop() {
    if (!scanning) return;
    const v = document.getElementById('video');
    if (v && v.readyState >= 2) {
      try {
        let text = null;
        if (detector) { const c = await detector.detect(v); if (c[0]) text = c[0].rawValue; }
        else {
          const w = 480, h = Math.round(v.videoHeight / v.videoWidth * w);
          canvas.width = w; canvas.height = h; ctx.drawImage(v, 0, 0, w, h);
          const code = window.jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' });
          if (code) text = code.data;
        }
        if (text && !(text === lastText && Date.now() - lastAt < 3500)) { lastText = text; lastAt = Date.now(); await onScan(text); }
      } catch {}
    }
    setTimeout(loop, 150);
  }

  // ---------- alur scan ----------
  async function manual(q) {
    if (!q) return;
    if (/^AMP-?\d+$/i.test(q) || /^[A-Z0-9]{6}$/i.test(q)) {
      try { return await onScan(q.toUpperCase()); } catch {}
    }
    const list = await api('GET', '/search?q=' + encodeURIComponent(q)).catch(() => []);
    const r = document.getElementById('result');
    r.innerHTML = `<div class="panel list">${list.length ? list.map((g, i) => `<button data-i="${i}"><b>${esc(g.name)}</b> <span class="tag ${g.category}">${CAT[g.category]}</span><br>
      <small>${esc(g.code)} · ${g.table ? esc(g.table) + ' · ' : ''}${g.checkin_at ? 'sudah check-in' : 'belum check-in'}</small></button>`).join('') : '<div class="muted">Tidak ditemukan.</div>'}</div>`;
    r.querySelectorAll('[data-i]').forEach(b => b.onclick = () => handleGuest(list[b.dataset.i]));
  }

  async function onScan(text) {
    try {
      const res = await api('GET', '/scan?text=' + encodeURIComponent(text));
      if (res.type === 'guest') return handleGuest(res.guest);
      if (res.type === 'envelope') return handleEnvelope(res.envelope);
    } catch (e) { if (e.message !== 'PIN diperlukan') { beep('bad'); panel('bad', 'TIDAK VALID', `<p>${esc(e.message)}</p>`); } }
  }

  function guestCard(g, extra = '') {
    return `<div class="tags"><span class="tag ${g.category}">${CAT[g.category]}</span>${SIDE[g.side] ? `<span class="tag">${SIDE[g.side]}</span>` : ''}
        <span class="tag">${RSVP[g.rsvp_status]}${g.rsvp_status === 'hadir' ? ' · ' + g.rsvp_pax + ' org' : ''}</span></div>
      <h2>${esc(g.name)}</h2>
      <div class="facts">
        <div class="table"><small>Meja</small><b>${esc(g.table || 'Bebas')}</b></div>
        <div><small>Kuota</small><b>${g.pax_quota} org</b></div>
        ${g.session ? `<div><small>Sesi</small><b>${esc(g.session)}</b></div>` : ''}
        ${g.dietary ? `<div><small>Makanan</small><b style="font-size:14px">${esc(g.dietary)}</b></div>` : ''}
        ${g.notes ? `<div style="grid-column:span 2"><small>Catatan</small>${esc(g.notes)}</div>` : ''}
      </div>${extra}`;
  }
  function panel(kind, status, html) {
    const r = document.getElementById('result');
    r.innerHTML = `<div class="panel result ${kind} flash"><div class="status ${kind}">${status}</div>${html}</div>`;
    return r;
  }
  function stepper(id, value, max) {
    return `<div class="stepper"><button type="button" data-step="-1">−</button><output id="${id}">${value}</output><button type="button" data-step="1">+</button>
      <span class="muted">orang${max ? ` (kuota ${max})` : ''}</span></div>`;
  }
  function bindStepper(root, id, max) {
    root.querySelectorAll('[data-step]').forEach(b => b.onclick = () => {
      const o = document.getElementById(id);
      const v = Math.max(1, Math.min(50, Number(o.textContent) + Number(b.dataset.step)));
      o.textContent = v; o.style.color = max && v > max ? 'var(--warn)' : '';
    });
  }

  async function handleGuest(g) {
    if (mode === 'checkin') {
      if (g.checkin_at) { beep('warn'); return panel('warn', `SUDAH CHECK-IN ${g.checkin_at.slice(11, 16)} (${g.checkin_pax} org)`, guestCard(g)); }
      if (g.rsvp_status === 'tidak') beep('warn'); else beep('ok');
      const def = g.rsvp_status === 'hadir' && g.rsvp_pax ? g.rsvp_pax : g.pax_quota;
      const r = panel(g.rsvp_status === 'tidak' ? 'warn' : 'ok', g.rsvp_status === 'tidak' ? 'UNDANGAN VALID · RSVP TIDAK HADIR' : 'UNDANGAN VALID',
        guestCard(g, stepper('pax', def, g.pax_quota) + `<button class="btn big" id="do">Check-in</button>`));
      bindStepper(r, 'pax', g.pax_quota);
      r.querySelector('#do').onclick = async e => {
        e.target.disabled = true;
        try {
          const res = await api('POST', '/checkin', { code: g.code, pax: Number(document.getElementById('pax').textContent) });
          beep('ok'); linkGuest = res.guest; setHint();
          const done = panel('ok', `CHECK-IN BERHASIL · ${res.guest.checkin_pax} ORG${res.over_quota ? ' (melebihi kuota)' : ''}`,
            guestCard(res.guest, `<p class="muted">Bawa amplop? Tempel stiker lalu scan sekarang untuk menautkan ke ${esc(res.guest.name)}.</p>
              <button class="btn ghost" id="next" style="width:100%">Selesai, tamu berikutnya</button>`));
          done.querySelector('#next').onclick = () => { linkGuest = null; setHint(); showIdle(); };
          loadStats();
        } catch (err) { beep('bad'); panel('bad', 'GAGAL', `<p>${esc(err.message)}</p>`); }
      };
    } else if (mode === 'souvenir') {
      if (g.souvenir_at) { beep('warn'); return panel('warn', `SOUVENIR SUDAH DIAMBIL ${g.souvenir_at.slice(11, 16)} (${g.souvenir_qty} pcs)`, guestCard(g)); }
      if (info.souvenir_requires_checkin && !g.checkin_at) { beep('bad'); return panel('bad', 'BELUM CHECK-IN', guestCard(g, '<p>Arahkan tamu ke meja penerima tamu terlebih dahulu.</p>')); }
      beep('ok');
      const r = panel('ok', 'BOLEH AMBIL SOUVENIR', guestCard(g, `${g.category !== 'reguler' ? `<p><b>Souvenir khusus ${CAT[g.category]}</b></p>` : ''}${stepper('qty', 1)}<button class="btn big" id="do">Berikan souvenir</button>`));
      bindStepper(r, 'qty');
      r.querySelector('#do').onclick = async e => {
        e.target.disabled = true;
        try { const res = await api('POST', '/souvenir', { code: g.code, qty: Number(document.getElementById('qty').textContent) }); beep('ok'); panel('ok', 'SOUVENIR TERCATAT', guestCard(res.guest)); loadStats(); }
        catch (err) { beep('bad'); panel('bad', 'GAGAL', `<p>${esc(err.message)}</p>`); }
      };
    } else if (mode === 'amplop') {
      if (linkGuest && linkGuest.envelope_no) return linkEnvelope(linkGuest.envelope_no, g);
      beep('ok'); linkGuest = g; setHint();
      const envs = (g.envelopes || []).map(e => `${e.envelope_no}${e.amount != null ? ' · ' + rp(e.amount) : ''}`).join(', ');
      panel('ok', 'TAMU DIPILIH', guestCard(g, `<p>${envs ? 'Amplop tercatat: ' + esc(envs) : 'Belum ada amplop tercatat.'}</p><p class="muted">Sekarang scan stiker amplopnya.</p>`));
    }
  }

  async function linkEnvelope(no, g, amount) {
    try {
      const res = await api('POST', '/envelope', { envelope_no: no, code: g ? g.code : undefined, amount });
      beep('ok'); linkGuest = null; setHint();
      showEnvelope(res.envelope, `AMPLOP ${no} TERCATAT`);
      loadStats();
    } catch (e) { beep('bad'); panel('bad', 'GAGAL', `<p>${esc(e.message)}</p>`); }
  }

  function handleEnvelope(env) {
    if (mode === 'souvenir') { beep('bad'); return panel('bad', 'BUKAN QR TAMU', '<p>Ini stiker amplop. Scan QR di undangan tamu.</p>'); }
    if (linkGuest && !linkGuest.envelope_no && !env.guest) return linkEnvelope(env.envelope_no, linkGuest);
    if (mode === 'checkin' && linkGuest && env.guest && env.guest.code !== linkGuest.code) {
      beep('bad'); return panel('bad', 'STIKER SUDAH DIPAKAI', `<p>${esc(env.envelope_no)} sudah tercatat untuk ${esc(env.guest.name)}. Gunakan stiker lain.</p>`);
    }
    beep('ok'); showEnvelope(env);
  }

  function showEnvelope(env, title) {
    const g = env.guest;
    const r = panel('ok', title || (env.registered ? 'AMPLOP TERDAFTAR' : 'AMPLOP BARU'), `<h2>${esc(env.envelope_no)}</h2>
      <p>${g ? `Dari <b>${esc(g.name)}</b> <span class="tag ${g.category}">${CAT[g.category]}</span> ${SIDE[g.side] ? `<span class="tag">${SIDE[g.side]}</span>` : ''}`
        : '<span style="color:var(--warn)">Belum tertaut ke tamu.</span> Scan QR tamu atau cari namanya.'}</p>
      ${mode === 'amplop' ? `<label class="muted">Nominal (isi saat amplop dibuka/dihitung)</label>
        <input class="amount" id="amt" inputmode="numeric" value="${env.amount ?? ''}" placeholder="0">
        <div class="quick">${[50, 100, 200, 300, 500, 1000].map(k => `<button type="button" data-k="${k * 1000}">${k >= 1000 ? k / 1000 + ' jt' : k + ' rb'}</button>`).join('')}
          <button type="button" data-k="0" style="grid-column:span 2">Hapus</button></div>
        <button class="btn big" id="save">Simpan</button>` : ''}`);
    if (!g && mode === 'amplop') { linkGuest = { envelope_no: env.envelope_no, name: env.envelope_no }; document.getElementById('cam-hint').textContent = `Scan QR tamu pemilik ${env.envelope_no}`; }
    const amt = r.querySelector('#amt');
    if (amt) {
      r.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { amt.value = b.dataset.k === '0' ? '' : b.dataset.k; });
      r.querySelector('#save').onclick = () => linkEnvelope(env.envelope_no, null, amt.value.replace(/\D/g, ''));
    }
  }

  function walkinForm() {
    const r = panel('ok', 'TAMU TANPA UNDANGAN', `<p class="muted">Dicatat sebagai tamu baru dan langsung check-in.</p>
      <input id="wn" class="amount" style="text-align:left;font-size:17px" placeholder="Nama tamu">
      ${stepper('wpax', 1)}<button class="btn big" id="do">Catat &amp; check-in</button>`);
    bindStepper(r, 'wpax');
    document.getElementById('wn').focus();
    r.querySelector('#do').onclick = async () => {
      const name = document.getElementById('wn').value.trim();
      if (!name) return;
      try { const res = await api('POST', '/walkin', { name, pax: Number(document.getElementById('wpax').textContent) }); beep('ok'); linkGuest = res.guest; setHint(); panel('ok', 'WALK-IN TERCATAT', guestCard(res.guest)); loadStats(); }
      catch (e) { panel('bad', 'GAGAL', `<p>${esc(e.message)}</p>`); }
    };
  }

  async function loadStats() {
    try {
      const { stats: s } = await api('GET', '/feed');
      document.getElementById('stats').innerHTML = `<div><b>${s.checked_in}</b><small>undangan hadir</small></div>
        <div><b>${s.pax_arrived}<span class="muted" style="font-size:12px">/${s.pax_expected}</span></b><small>orang datang</small></div>
        <div><b>${mode === 'souvenir' ? s.souvenir_given : s.envelopes}</b><small>${mode === 'souvenir' ? 'souvenir' : 'amplop'}</small></div>`;
    } catch {}
  }

  async function start() {
    try { info = await api('GET', '/info'); document.title = 'Scanner — ' + info.names; shell(); }
    catch (e) { if (e.message !== 'PIN diperlukan') app.innerHTML = `<div class="login">${esc(e.message)}</div>`; }
  }
  start();
})();
