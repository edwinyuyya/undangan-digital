/* Interaksi situs pemasaran: navigasi, animasi gulir, dashboard yang bergerak, dan ubin hari H. */
(function () {
  // Ganti nomor WhatsApp di sini (format 62...). Kosong = WhatsApp akan meminta memilih kontak.
  var CONFIG = { wa: '', pesan: 'Halo, saya ingin konsultasi undangan digital.' };

  var gsap = window.gsap, ST = window.ScrollTrigger;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var EASE = 'power3.out';
  if (gsap && ST) gsap.registerPlugin(ST);

  /* Tautan WhatsApp */
  $$('[data-wa]').forEach(function (a) {
    var plan = a.getAttribute('data-wa-plan');
    var text = plan ? 'Halo, saya ingin tanya paket ' + plan + ' untuk undangan digital.' : CONFIG.pesan;
    a.href = 'https://wa.me/' + CONFIG.wa.replace(/\D/g, '') + '?text=' + encodeURIComponent(text);
    a.target = '_blank'; a.rel = 'noopener';
  });

  /* Menu HP */
  var menuBtn = $('#menuBtn'), menu = $('#menu');
  function setMenu(open) {
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.setAttribute('aria-label', open ? 'Tutup menu' : 'Buka menu');
    if (open) {
      menu.hidden = false;
      document.documentElement.style.overflow = 'hidden';
      $$('a', menu).forEach(function (el, i) { el.style.transitionDelay = Math.min(i * 60, 400) + 'ms'; });
      requestAnimationFrame(function () { requestAnimationFrame(function () { menu.classList.add('is-open'); }); });
    } else {
      menu.classList.remove('is-open');
      document.documentElement.style.overflow = '';
      setTimeout(function () { if (menuBtn.getAttribute('aria-expanded') === 'false') menu.hidden = true; }, 300);
    }
  }
  menuBtn.addEventListener('click', function () { setMenu(menuBtn.getAttribute('aria-expanded') !== 'true'); });
  $$('a', menu).forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !menu.hidden) setMenu(false); });

  /* Tanda bagian yang sedang dibaca di navigasi */
  var navLinks = $$('.nav-links a');
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (!en.isIntersecting) return;
      navLinks.forEach(function (a) { a.classList.toggle('is-current', a.getAttribute('href') === '#' + en.target.id); });
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  ['dashboard', 'hari-h', 'tema', 'paket', 'tanya'].forEach(function (id) { var el = document.getElementById(id); if (el) io.observe(el); });

  /* Undangan demo di dalam HP */
  var frame = $('#heroFrame'), loading = $('.phone-loading');
  function loadFrame() {
    if (frame.src) return;
    frame.addEventListener('load', function () { setTimeout(function () { loading.classList.add('is-hidden'); }, 250); }, { once: true });
    frame.src = frame.getAttribute('data-src');
  }

  /* Format angka */
  function fmt(n, rp) { n = Math.round(n); return rp ? n.toLocaleString('id-ID') : String(n); }
  function countTo(el, to, dur, from) {
    var o = { v: from || 0 }, rp = el.hasAttribute('data-rp');
    return gsap.to(o, { v: to, duration: dur || 1.2, ease: 'power2.out', onUpdate: function () { el.textContent = fmt(o.v, rp); } });
  }

  if (!gsap || !ST) { // cadangan bila skrip animasi gagal dimuat
    document.documentElement.classList.remove('js');
    loadFrame();
    return;
  }

  /* Hero masuk (dipanggil oleh pembuka, atau langsung jika pembuka dilewati) */
  var heroDone = false;
  function heroIn(skipPhone) {
    if (heroDone) return; heroDone = true;
    loadFrame();
    var tl = gsap.timeline();
    tl.to('.hero-in', { opacity: 1, y: 0, duration: 0.8, ease: EASE, stagger: 0.08 }, 0);
    if (!skipPhone) tl.fromTo('.phone-tilt', { opacity: 0, y: 32 }, { opacity: 1, y: 0, duration: 0.9, ease: EASE }, 0.1);
    tl.fromTo('.chip', { opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1, duration: 0.6, ease: 'back.out(1.6)', stagger: 0.12 }, 0.5);
    tl.add(floatChips, 1.2);
    tl.add(enableTilt, 0.6);
  }
  window.__site = { heroIn: heroIn, loadFrame: loadFrame };

  function floatChips() {
    if (reduce) return;
    $$('.chip').forEach(function (c, i) {
      gsap.to(c, { y: i % 2 ? 8 : -8, duration: 2.4 + i * 0.4, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    });
  }

  /* HP condong mengikuti kursor */
  function enableTilt() {
    if (reduce || !window.matchMedia('(pointer: fine)').matches) return;
    var el = $('#phoneTilt');
    var rx = gsap.quickTo(el, 'rotationX', { duration: 0.8, ease: 'power3.out' });
    var ry = gsap.quickTo(el, 'rotationY', { duration: 0.8, ease: 'power3.out' });
    gsap.set(el, { rotationY: -10, rotationX: 4 });
    window.addEventListener('pointermove', function (e) {
      if (window.scrollY > window.innerHeight) return;
      var x = e.clientX / window.innerWidth - 0.5, y = e.clientY / window.innerHeight - 0.5;
      ry(-10 + x * 16); rx(4 - y * 10);
    }, { passive: true });
  }

  /* Elemen muncul saat digulir */
  $$('.reveal').forEach(function (el) {
    ST.create({ trigger: el, start: 'top 88%', once: true, onEnter: function () {
      gsap.to(el, { opacity: 1, y: 0, duration: reduce ? 0.01 : 0.8, ease: EASE });
    } });
  });

  /* ---------- Dashboard yang mengisi dirinya sendiri ---------- */
  var dash = $('#dash');
  var steps = $$('.step'), sides = $$('.ds-item'), scenes = $$('.scene');

  // kursi meja 7: 6 terisi, 3 akan menyala saat kuota dinaikkan
  var seatGrid = $('#seatGrid');
  for (var i = 0; i < 10; i++) { var s = document.createElement('i'); if (i < 6) s.className = 'on'; seatGrid.appendChild(s); }
  var seats = $$('i', seatGrid);

  function typeTween(el, dur) {
    var txt = el.getAttribute('data-text'), o = { n: 0 };
    return gsap.to(o, { n: txt.length, duration: dur, ease: 'none', onUpdate: function () { el.textContent = txt.slice(0, Math.round(o.n)); } });
  }
  function showScene(tl, idx, at) {
    tl.to(scenes[idx - 1], { autoAlpha: 0, y: -16, duration: 0.3, ease: 'power2.in' }, at)
      .fromTo(scenes[idx], { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: 0.4, ease: EASE }, at + 0.2);
  }

  var story = gsap.timeline({ defaults: { ease: 'power2.out' } });
  // Adegan 1: ketik data acara
  var types = $$('.type', scenes[0]);
  story.add(typeTween(types[0], 0.6), 0)
    .add(typeTween(types[1], 0.5), 0.6)
    .add(typeTween(types[2], 0.3), 0.9)
    .add(typeTween(types[3], 0.6), 1.2)
    .fromTo('.map', { opacity: 0.4, scale: 0.96 }, { opacity: 1, scale: 1, duration: 0.4 }, 1.6)
    .fromTo('.pin', { y: -24, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, ease: 'bounce.out' }, 1.8)
    .to('[data-tg]', { backgroundColor: '#7C8C74', duration: 0.2 }, 2.1)
    .to('[data-tg] i', { x: 16, duration: 0.25 }, 2.1)
    .to({}, { duration: 0.3 }, 2.3);

  // Adegan 2: tamu & kuota
  showScene(story, 1, 2.6);
  var pill = $('[data-count]', scenes[1]);
  var pillO = { v: 0 };
  story.to(pillO, { v: 148, duration: 0.6, onUpdate: function () { pill.textContent = fmt(pillO.v); } }, 2.8)
    .fromTo($$('.g-row', scenes[1]), { x: 24, opacity: 0 }, { x: 0, opacity: 1, duration: 0.4, stagger: 0.12 }, 2.9);
  var q = { v: 1 }, quotaVal = $('#quotaVal'), knob = $('#sliderKnob'), fill = $('#sliderFill');
  function setQuota() {
    var p = (q.v - 1) / 3;
    knob.style.left = (p * 100) + '%';
    fill.style.transform = 'scaleX(' + Math.max(p, 0.03) + ')';
    var n = Math.round(q.v);
    quotaVal.textContent = n + ' orang';
    seats.forEach(function (el, i) { el.classList.toggle('new', i >= 6 && i < 6 + n - 1); });
  }
  setQuota();
  story.to(q, { v: 4, duration: 1.2, ease: 'power1.inOut', onUpdate: setQuota }, 3.5)
    .to({}, { duration: 0.3 }, 4.7);

  // Adegan 3: tema
  showScene(story, 2, 5.0);
  var ring = $('#swRing'), sws = $$('.sw'), timgs = $$('[data-theme-img]');
  story.fromTo(sws, { opacity: 0, x: -16 }, { opacity: 1, x: 0, duration: 0.3, stagger: 0.08 }, 5.2)
    .fromTo('.mini-phone', { rotationY: -30, opacity: 0 }, { rotationY: 0, opacity: 1, duration: 0.6, ease: EASE }, 5.3);
  [1, 2, 0].forEach(function (t, k) {
    var at = 6.0 + k * 0.8;
    story.to(ring, { y: function () { return sws[t].offsetTop; }, duration: 0.4, ease: 'power3.inOut' }, at)
      .to(timgs, { opacity: function (j) { return j === t ? 1 : 0; }, duration: 0.4 }, at + 0.15);
  });
  story.to({}, { duration: 0.3 }, 8.4);

  // Adegan 4: kirim
  showScene(story, 3, 8.7);
  var sbtns = $$('.s-btn', scenes[3]);
  story.fromTo($$('.s-row', scenes[3]), { y: 16, opacity: 0 }, { y: 0, opacity: 1, duration: 0.3, stagger: 0.08 }, 8.9);
  sbtns.forEach(function (b, k) {
    story.to(b, { scale: 0.9, duration: 0.12, yoyo: true, repeat: 1 }, 9.4 + k * 0.35);
  });
  function setSent(t) {
    sbtns.forEach(function (b, k) {
      var on = t >= 9.52 + k * 0.35;
      if (b.classList.contains('is-sent') === on) return;
      b.classList.toggle('is-sent', on);
      b.querySelector('em').textContent = on ? 'Terkirim' : 'Kirim';
      b.querySelector('.ph').className = on ? 'ph ph-check' : 'ph ph-whatsapp-logo';
    });
  }
  var cnts = $$('[data-count]', scenes[3]);
  var c1 = { v: 0 }, c2 = { v: 0 };
  story.to(c1, { v: 137, duration: 1.2, onUpdate: function () { cnts[0].textContent = fmt(c1.v); } }, 9.4)
    .to(c2, { v: 96, duration: 1.2, onUpdate: function () { cnts[1].textContent = fmt(c2.v); } }, 9.7)
    .fromTo('#barSent', { scaleX: 0 }, { scaleX: 137 / 148, duration: 1.2 }, 9.4)
    .fromTo('#barOpen', { scaleX: 0 }, { scaleX: 96 / 148, duration: 1.2 }, 9.7)
    .fromTo('.fc-wa', { opacity: 0, y: 24, rotation: 4 }, { opacity: 1, y: 0, rotation: -2, duration: 0.6, ease: 'back.out(1.6)' }, 10.0)
    .to({}, { duration: 0.6 }, 10.8);

  var marks = [0, 2.6, 5.0, 8.7];
  function setStep(t) {
    var idx = 0;
    marks.forEach(function (m, k) { if (t >= m + 0.1) idx = k; });
    steps.forEach(function (s, k) { s.classList.toggle('is-on', k === idx); });
    sides.forEach(function (s, k) { s.classList.toggle('is-on', k === idx); });
  }
  story.eventCallback('onUpdate', function () { setStep(story.time()); setSent(story.time()); });

  var mm = gsap.matchMedia();
  mm.add('(min-width: 721px)', function () {
    ST.create({ trigger: '#storyPin', start: 'center center', end: '+=3200', pin: true, scrub: 0.6, animation: story, anticipatePin: 1 });
    gsap.fromTo(dash, { rotationX: 16, rotationY: -18, rotationZ: 2, y: 64 }, {
      rotationX: 0, rotationY: -4, rotationZ: 0, y: 0, ease: 'none',
      scrollTrigger: { trigger: '.story', start: 'top 85%', end: 'top 10%', scrub: 0.6 }
    });
  });
  mm.add('(max-width: 720px)', function () {
    ST.create({ trigger: '#storyPin', start: 'top 88px', end: '+=2400', pin: true, scrub: 0.6, animation: story, anticipatePin: 1 });
    gsap.fromTo(dash, { rotationX: 14, y: 32 }, { rotationX: 0, y: 0, ease: 'none', scrollTrigger: { trigger: '.story', start: 'top 90%', end: 'top 20%', scrub: 0.6 } });
  });

  /* ---------- Tagline: kata demi kata ---------- */
  var tag = $('#tagline');
  var words = tag.textContent.trim().split(/\s+/);
  tag.setAttribute('aria-label', tag.textContent.trim());
  tag.innerHTML = words.map(function (w) { return '<span class="w" aria-hidden="true">' + w + '</span>'; }).join(' ');
  var wEls = $$('.w', tag);
  if (reduce) wEls.forEach(function (w) { w.classList.add('is-on'); });
  else {
    var queue = [], busy = false;
    function pump() {
      if (!queue.length) { busy = false; return; }
      busy = true; queue.shift().classList.add('is-on'); setTimeout(pump, 70);
    }
    var wio = new IntersectionObserver(function (entries) {
      entries.filter(function (e) { return e.isIntersecting; })
        .sort(function (a, b) { return wEls.indexOf(a.target) - wEls.indexOf(b.target); })
        .forEach(function (e) { wio.unobserve(e.target); queue.push(e.target); });
      if (!busy) pump();
    }, { rootMargin: '0px 0px -40% 0px' });
    wEls.forEach(function (w) { wio.observe(w); });
  }

  /* ---------- Ubin hari H: animasi berulang saat terlihat ---------- */
  function loopWhenVisible(el, tl) {
    tl.pause();
    ST.create({ trigger: el, start: 'top 85%', end: 'bottom 10%', onToggle: function (self) { self.isActive ? tl.play() : tl.pause(); } });
  }

  // QR palsu yang tampak meyakinkan
  var qr = $('#qrArt'), N = 13, seed = 7;
  function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
  function finder(x, y) {
    var spots = [[0, 0], [N - 5, 0], [0, N - 5]];
    for (var k = 0; k < 3; k++) {
      var fx = x - spots[k][0], fy = y - spots[k][1];
      if (fx >= 0 && fx < 5 && fy >= 0 && fy < 5) return (fx === 0 || fx === 4 || fy === 0 || fy === 4 || (fx === 2 && fy === 2)) ? 1 : 0;
    }
    return -1;
  }
  for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
    var f = finder(x, y), cell = document.createElement('i');
    if (f === 0 || (f === -1 && rnd() < 0.5)) cell.className = 'o';
    qr.appendChild(cell);
  }

  if (!reduce) {
    var scanTile = $('.tile-scan'), odo = $('#odo');
    var odoO = { v: 212 };
    var tScan = gsap.timeline({ repeat: -1, repeatDelay: 0.6 });
    tScan.set('.scan-card', { opacity: 0, y: 24 })
      .set('.scan-btn', { backgroundColor: '#2A2420' })
      .fromTo('.scan-line', { y: 0 }, { y: 104, duration: 0.9, ease: 'sine.inOut', yoyo: true, repeat: 1 })
      .to('.corner', { borderColor: '#9DB596', duration: 0.2 }, '-=0.2')
      .to('.scan-card', { opacity: 1, y: 0, duration: 0.5, ease: 'back.out(1.5)' })
      .to('.scan-btn', { scale: 0.95, duration: 0.12, yoyo: true, repeat: 1 }, '+=0.5')
      .to('.scan-btn', { backgroundColor: '#5E7D5A', duration: 0.2 })
      .add(function () { odoO.v = 212; })
      .to(odoO, { v: 217, duration: 0.8, ease: 'power2.out', onUpdate: function () { odo.textContent = Math.round(odoO.v); } }, '<')
      .to('.scan-card', { opacity: 0, y: -16, duration: 0.4, ease: 'power2.in' }, '+=1.2')
      .to('.corner', { borderColor: '#D9C29A', duration: 0.2 }, '<');
    loopWhenVisible(scanTile, tScan);

    var envTile = $('.tile-env'), amt = $('.env-amt [data-count]');
    var amtO = { v: 0 };
    var tEnv = gsap.timeline({ repeat: -1, repeatDelay: 0.8 });
    tEnv.set('.env-card', { opacity: 0, x: 24 }).set('.env-arrow path', { strokeDashoffset: 160 })
      .fromTo('.env-body', { x: -48, rotation: -12, opacity: 0 }, { x: 0, rotation: -4, opacity: 1, duration: 0.7, ease: 'back.out(1.4)' })
      .fromTo('.sticker', { scale: 1.6, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.35, ease: 'back.out(2)' }, '+=0.1')
      .to('.env-arrow path', { strokeDashoffset: 0, duration: 0.6, ease: 'power2.inOut', stagger: 0.2 })
      .to('.env-card', { opacity: 1, x: 0, duration: 0.5, ease: 'back.out(1.4)' }, '-=0.3')
      .add(function () { amtO.v = 0; })
      .to(amtO, { v: 1500000, duration: 1, ease: 'power2.out', onUpdate: function () { amt.textContent = fmt(amtO.v, true); } }, '<')
      .to(['.env-body', '.env-card'], { opacity: 0, duration: 0.4 }, '+=1.6');
    loopWhenVisible(envTile, tEnv);

    var tSouv = gsap.timeline({ repeat: -1, repeatDelay: 1 });
    tSouv.set('.sv-row', { opacity: 0, y: 16 })
      .to('.sv-ok', { opacity: 1, y: 0, duration: 0.4, ease: EASE, stagger: 0.35 })
      .to('.sv-no', { opacity: 1, y: 0, duration: 0.4, ease: EASE }, '+=0.4')
      .fromTo('.sv-no', { x: 0 }, { keyframes: { x: [0, -8, 8, -6, 6, -2, 0] }, duration: 0.5, ease: 'none' })
      .to('.sv-row', { opacity: 0, duration: 0.4 }, '+=1.8');
    loopWhenVisible($('.tile-souv'), tSouv);

    var names = $$('.tv-names b'), tTv = gsap.timeline({ repeat: -1 });
    names.forEach(function (n) {
      tTv.fromTo(n, { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.6, ease: EASE })
        .to(n, { opacity: 0, y: -16, duration: 0.5, ease: 'power2.in' }, '+=1.4');
    });
    loopWhenVisible($('.tile-tv'), tTv);

    var tStats = gsap.timeline({ repeat: -1, repeatDelay: 2 });
    $$('.tile-stats [data-count]').forEach(function (el) {
      var o = { v: 0 }, to = +el.getAttribute('data-count');
      tStats.fromTo(o, { v: 0 }, { v: to, duration: 1.4, ease: 'power2.out', onUpdate: function () { el.textContent = fmt(o.v); } }, 0);
    });
    tStats.fromTo('.bars i', { scaleY: 0 }, { scaleY: 1, duration: 0.8, ease: EASE, stagger: 0.06 }, 0.1)
      .to('.bars i', { scaleY: 0.08, duration: 0.5, ease: 'power2.in', stagger: 0.03 }, '+=2.4');
    loopWhenVisible($('.tile-stats'), tStats);
  } else {
    $$('.tile-stats [data-count], .env-amt [data-count]').forEach(function (el) { el.textContent = fmt(+el.getAttribute('data-count'), el.hasAttribute('data-rp')); });
    gsap.set(['.scan-card', '.env-card', '.sv-row', '.tv-names b:first-child'], { opacity: 1 });
    gsap.set('.bars i', { scaleY: 1 }); gsap.set('.env-arrow path', { strokeDashoffset: 0 });
  }

  /* Kartu tema condong saat disentuh kursor */
  if (!reduce && window.matchMedia('(pointer: fine)').matches) {
    $$('.theme-card').forEach(function (card) {
      var rx = gsap.quickTo(card, 'rotationX', { duration: 0.6, ease: 'power3.out' });
      var ry = gsap.quickTo(card, 'rotationY', { duration: 0.6, ease: 'power3.out' });
      card.addEventListener('pointermove', function (e) {
        var r = card.getBoundingClientRect();
        ry(((e.clientX - r.left) / r.width - 0.5) * 10); rx(-((e.clientY - r.top) / r.height - 0.5) * 10);
      });
      card.addEventListener('pointerleave', function () { rx(0); ry(0); });
    });
  }

  // Tanpa pembuka (gerak dikurangi): langsung tampilkan hero
  if (reduce) { gsap.set('.phone-tilt', { opacity: 1 }); heroIn(true); }
})();
